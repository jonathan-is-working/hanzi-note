/**
 * Services applicatifs : orchestrent domaine + adaptateurs. Aucune logique d'UI.
 */
import * as db from '../adapters/db'
import { now as clockNow } from './clock'
import * as reminders from '../adapters/reminders'
import { resolveVoice } from '../adapters/tts'
import { audioStatus, type AudioStatus, type VoiceIdentity } from '../domain/audio'
import type { EntryRevisionRow, ReviewEventRow, SkillStateRow } from '../domain/backup'
import * as F from '../domain/fsrs'
import { hasMeaning } from '../domain/lexicon'
import { toneKey } from '../domain/pinyin'
import { nextReminder } from '../domain/reminder'
import { buildQueue, localDateOf, type Counts, type Grade, type QueueItem, type Skill } from '../domain/reviewPolicy'

let schedulerPromise: ReturnType<typeof F.createScheduler> | null = null
export const scheduler = () => (schedulerPromise ??= F.createScheduler())

// ---------------------------------------------------------------- réglages

export interface ReminderSetting { enabled: boolean; hour: number }
export const DEFAULT_REMINDER: ReminderSetting = { enabled: false, hour: 19 }
export const getReminderSetting = () => db.getSetting<ReminderSetting>('reminder', DEFAULT_REMINDER)
export const getVoiceName = () => db.getSetting<string | null>('tts_voice', null)

export async function currentVoice(): Promise<VoiceIdentity | null> {
  try { return (await resolveVoice(await getVoiceName()))?.identity ?? null } catch { return null }
}

// ---------------------------------------------------------------- instantané

export interface Snapshot {
  entries: EntryRevisionRow[]
  states: SkillStateRow[]
  audio: Map<string, AudioStatus>
  voice: VoiceIdentity | null
  queue: QueueItem[]
  counts: Counts
  today: string
}

export async function loadSnapshot(now = clockNow()): Promise<Snapshot> {
  const [entries, states, quals, voice] = await Promise.all([db.listEntries(), db.listStates(), db.listAudioQualifications(), currentVoice()])
  const today = localDateOf(now).local_date
  const [reviewedToday, introducedTodayCount] = await Promise.all([db.reviewedOn(today), db.introducedOn(today)])
  // Décision utilisateur (D22) : pas de vérification de prononciation ; l'écoute est disponible
  // dès qu'une voix chinoise est choisie.
  void quals; void audioStatus
  const audio = new Map<string, AudioStatus>(entries.map((e) => [e.id, voice ? 'verified' : 'unavailable']))
  const verified = new Set(voice ? entries.map((e) => e.id) : [])
  const { queue, counts } = buildQueue({
    entries: entries.map((e) => ({ id: e.id, created_at_utc: e.created_at_utc, hasMeaning: hasMeaning(e) })),
    states: states.map((s) => ({ entry_revision_id: s.entry_revision_id, skill: s.skill as Skill, availability: s.availability as never, due_at_utc: s.due_at_utc, hasCard: s.scheduler_card_json !== null })),
    audioVerified: verified, reviewedToday, introducedTodayCount, now,
  })
  return { entries, states, audio, voice, queue, counts, today }
}

/** Homophones stricts présents dans le carnet (même pinyin tonal, autre forme ou autre sens). */
export function homophones(entries: EntryRevisionRow[], e: EntryRevisionRow): EntryRevisionRow[] {
  const k = toneKey(e.pinyin_canonical)
  return entries.filter((x) => x.entry_id !== e.entry_id && toneKey(x.pinyin_canonical) === k)
}

// ---------------------------------------------------------------- notation

export interface GradeRequest {
  eventId: string
  sessionId: string
  entry: EntryRevisionRow
  skill: Skill
  grade: Grade
  exerciseType: string
  solutionRevealedEarly: boolean
  autonomyDeclared: boolean
}

/** Calcule la nouvelle carte FSRS puis écrit événement + état en UNE transaction. */
export async function grade(r: GradeRequest): Promise<db.ReviewWriteResult> {
  const s = await scheduler()
  const state = await db.getSkillState(r.entry.id, r.skill)
  if (!state) throw new Error('État SRS introuvable')
  const now = clockNow()
  const card = state.scheduler_card_json ? F.deserializeCard(state.scheduler_card_json) : F.newCard(s, now)
  const next = F.reviewCard(s, card, r.grade, now)
  const event: ReviewEventRow = {
    id: r.eventId, session_id: r.sessionId, entry_revision_id: r.entry.id, skill: r.skill,
    exercise_type: r.exerciseType, evaluation_method: 'self_assessment', rating: r.grade,
    autonomy_declared: r.autonomyDeclared ? 1 : 0, solution_revealed_early: r.solutionRevealedEarly ? 1 : 0,
    reviewed_at_utc: now.toISOString(), ...localDateOf(now),
    scheduler_library_version: F.SCHEDULER_LIBRARY_VERSION, scheduler_model: F.SCHEDULER_MODEL, schema_version: db.SCHEMA_VERSION,
  }
  const res = await db.recordReview(event, { scheduler_card_json: F.serializeCard(next), due_at_utc: next.dueAt.toISOString() })
  void refreshReminder().catch(() => undefined)
  return res
}

// ---------------------------------------------------------------- rappel

/** Recalcule l'unique rappel (FR-NOTIF-02). Ne fait RIEN tant que le rappel n'est pas activé. */
export async function refreshReminder(): Promise<{ scheduledAt: Date | null; reason: string }> {
  const setting = await getReminderSetting()
  if (!setting.enabled) return { scheduledAt: null, reason: 'rappel désactivé' }
  if ((await reminders.permissionState()) !== 'granted') return { scheduledAt: null, reason: 'permission refusée' }
  const snap = await loadSnapshot()
  const reviewed = await db.reviewedOn(snap.today)
  const dueTimes = snap.states.filter((s) => s.availability === 'active' && s.due_at_utc && !reviewed.has(s.entry_revision_id)).map((s) => new Date(s.due_at_utc!))
  const at = nextReminder({ now: clockNow(), hour: setting.hour, dueTimes, todayQueueEmpty: snap.queue.length === 0 })
  if (!at) { await reminders.cancelReminder(); return { scheduledAt: null, reason: 'aucune échéance connue' } }
  await reminders.scheduleReminder(at, 'Des révisions vous attendent.')
  return { scheduledAt: at, reason: 'planifié (inexact)' }
}
