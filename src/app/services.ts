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
import { gradeBook, masteryOf, skillKey, type Mastery } from '../domain/mastery'
import { nextReminder } from '../domain/reminder'
import { buildQueue, localDateOf, MODE_SKILLS, type Counts, type Grade, type QueueInput, type QueueItem, type ReviewMode, type Skill } from '../domain/reviewPolicy'
import { t } from '../i18n'

const schedulers: Partial<Record<F.Pace, ReturnType<typeof F.createScheduler>>> = {}
export const scheduler = (pace: F.Pace) => (schedulers[pace] ??= F.createScheduler(pace))

// ---------------------------------------------------------------- settings

export interface ReminderSetting { enabled: boolean; hour: number }
export const DEFAULT_REMINDER: ReminderSetting = { enabled: false, hour: 19 }
export const getReminderSetting = () => db.getSetting<ReminderSetting>('reminder', DEFAULT_REMINDER)
export const getPace = () => db.getSetting<F.Pace>('review_pace', F.DEFAULT_PACE)
export const getReviewMode = () => db.getSetting<ReviewMode>('review_mode', 'mix')
export const getVoiceName = () => db.getSetting<string | null>('tts_voice', null)

export async function currentVoice(): Promise<VoiceIdentity | null> {
  try { return (await resolveVoice(await getVoiceName()))?.identity ?? null } catch { return null }
}

// ---------------------------------------------------------------- snapshot

export interface Snapshot {
  entries: EntryRevisionRow[]
  states: SkillStateRow[]
  audio: Map<string, AudioStatus>
  voice: VoiceIdentity | null
  queues: Record<ReviewMode, QueueItem[]>
  /** Session made only of the cards last graded Again/Hard. */
  weakQueue: QueueItem[]
  mastery: Mastery
  counts: Counts
  today: string
}

const stored = (card: F.SchedulerCard) => ({ scheduler_card_json: F.serializeCard(card), due_at_utc: card.dueAt.toISOString() })

/** Aligns cards with the chosen pace (after an update, a restore or a change in settings). */
async function alignPace(): Promise<void> {
  const pace = await getPace()
  const s = await scheduler(pace)
  await db.rescheduleAll(pace, (history) => { const card = F.replayCard(s, history.map((e) => ({ rating: e.rating as Grade, reviewed_at_utc: e.reviewed_at_utc }))); return card && stored(card) })
}

export async function loadSnapshot(now = clockNow()): Promise<Snapshot> {
  // Existing due dates stay usable if this fails; it is retried on the next load.
  await alignPace().catch((e) => console.error('alignPace', e))
  const [entries, states, quals, voice, grades] = await Promise.all([db.listEntries(), db.listStates(), db.listAudioQualifications(), currentVoice(), db.gradeHistory()])
  const today = localDateOf(now).local_date
  // D22: no pronunciation check; listening is available
  // as soon as a Chinese voice is selected.
  void quals; void audioStatus
  const audio = new Map<string, AudioStatus>(entries.map((e) => [e.id, voice ? 'verified' : 'unavailable']))
  const verified = new Set(voice ? entries.map((e) => e.id) : [])
  const mastery = masteryOf(entries.filter(hasMeaning).map((e) => e.id), gradeBook(grades), voice !== null)
  const input: QueueInput = {
    entries: entries.map((e) => ({ id: e.id, created_at_utc: e.created_at_utc, hasMeaning: hasMeaning(e) })),
    states: states.map((s) => ({ entry_revision_id: s.entry_revision_id, skill: s.skill as Skill, availability: s.availability as never, due_at_utc: s.due_at_utc, hasCard: s.scheduler_card_json !== null })),
    audioVerified: verified, now,
    weak: mastery.hard.flatMap((h) => h.skills.map((k) => skillKey(h.id, k))),
  }
  const { queue: mix, counts } = buildQueue(input)
  const only = (mode: ReviewMode) => buildQueue({ ...input, skills: MODE_SKILLS[mode] }).queue
  const queues = { reading: only('reading'), writing: only('writing'), mix }
  const { queue: weakQueue } = buildQueue({ ...input, weakOnly: true })
  return { entries, states, audio, voice, queues, weakQueue, mastery, counts, today }
}

/** Strict homophones in the notebook (same toned pinyin, different form or meaning). */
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

/** Computes the new FSRS card, then writes event + state in ONE transaction. */
export async function grade(r: GradeRequest): Promise<db.ReviewWriteResult> {
  const pace = await getPace()
  const s = await scheduler(pace)
  const state = await db.getSkillState(r.entry.id, r.skill)
  if (!state) throw new Error('SRS state not found')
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
  const res = await db.recordReview(event, stored(next), pace)
  void refreshReminder().catch(() => undefined)
  return res
}

// ---------------------------------------------------------------- reminder

/** Recomputes the single reminder (FR-NOTIF-02). Does NOTHING until the reminder is enabled. */
export async function refreshReminder(): Promise<{ scheduledAt: Date | null; reason: string }> {
  const setting = await getReminderSetting()
  if (!setting.enabled) return { scheduledAt: null, reason: t('reminder.reasonDisabled') }
  if ((await reminders.permissionState()) !== 'granted') return { scheduledAt: null, reason: t('reminder.reasonPermission') }
  const snap = await loadSnapshot()
  const reviewed = await db.reviewedOn(snap.today)
  const dueTimes = snap.states.filter((s) => s.availability === 'active' && s.due_at_utc && !reviewed.has(s.entry_revision_id)).map((s) => new Date(s.due_at_utc!))
  const at = nextReminder({ now: clockNow(), hour: setting.hour, dueTimes, todayQueueEmpty: !snap.queues.mix.some((q) => q.kind === 'due') })
  if (!at) { await reminders.cancelReminder(); return { scheduledAt: null, reason: t('reminder.reasonNothing') } }
  await reminders.scheduleReminder(at, t('reminder.body'))
  return { scheduledAt: at, reason: t('reminder.reasonScheduled') }
}
