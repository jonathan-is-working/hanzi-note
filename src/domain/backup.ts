/**
 * Format d'export métier versionné (FR-BACKUP-01/02), distinct du dump SQL
 * du plugin (cf. issue #685). Validation stricte avant toute écriture.
 */
export const BACKUP_FORMAT = 'hanzinote-backup'
export const BACKUP_FORMAT_VERSION = 3

export interface EntryRevisionRow {
  id: string; entry_id: string; simplified: string; traditional: string | null
  pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null
  notes: string | null; source_json: string; created_at_utc: string; archived_at_utc: string | null
  theme?: string | null
}
export interface SkillStateRow {
  entry_revision_id: string; skill: string; availability: string
  scheduler_card_json: string | null; due_at_utc: string | null
  scheduler_library_version: string; scheduler_model: string; scheduler_config_id: string
  updated_at_utc: string
}
export interface ReviewEventRow {
  id: string; session_id: string; entry_revision_id: string; skill: string
  exercise_type: string; evaluation_method: string; rating: string
  autonomy_declared: number; solution_revealed_early: number
  reviewed_at_utc: string; local_date: string; tz_offset_minutes: number
  scheduler_library_version: string; scheduler_model: string; schema_version: number
}

export interface AudioQualificationBackupRow {
  entry_revision_id: string; voice_engine: string; voice_id: string; android_locale: string
  status: 'verified' | 'unavailable'; audio_source: 'tts'; verified_at_utc: string
}
export interface PracticeEventRow { id: string; entry_revision_id: string; character: string; activity: 'guided_strokes'; mistakes: number | null; created_at_utc: string }
export interface SchedulerConfigRow { id: string; library: string; library_version: string; model: string; config_json: string; created_at_utc: string }
export interface TrainingEventRow { id: string; entry_revision_id: string; mode: string; correct: number; created_at_utc: string; local_date: string }
export interface SettingRow { key: string; value_json: string }

export interface Backup {
  format: typeof BACKUP_FORMAT
  format_version: number
  exported_at_utc: string
  schema_version: number
  entry_revisions: EntryRevisionRow[]
  skill_states: SkillStateRow[]
  review_events: ReviewEventRow[]
  audio_qualifications: AudioQualificationBackupRow[]
  practice_events: PracticeEventRow[]
  scheduler_configs: SchedulerConfigRow[]
  settings: SettingRow[]
  /** v3+ (absent des sauvegardes v2). */
  training_events?: TrainingEventRow[]
}

const ARRAYS = ['entry_revisions', 'skill_states', 'review_events', 'audio_qualifications', 'practice_events', 'scheduler_configs', 'settings'] as const

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/
export const SKILLS = ['reading', 'listening', 'writing'] as const
export const AVAILABILITY = ['not_introduced', 'active', 'blocked_audio', 'blocked_content'] as const
export const RATINGS = ['again', 'hard', 'good', 'easy'] as const

export type ValidationResult = { ok: true; backup: Backup } | { ok: false; errors: string[] }

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function validateBackup(text: string, supportedSchema: number): ValidationResult {
  const errors: string[] = []
  let data: unknown
  try { data = JSON.parse(text) } catch (e) { return { ok: false, errors: [`JSON illisible : ${(e as Error).message}`] } }
  if (!isObj(data)) return { ok: false, errors: ['Racine non objet'] }
  if (data.format !== BACKUP_FORMAT) errors.push('format inconnu')
  if (data.format_version !== 2 && data.format_version !== BACKUP_FORMAT_VERSION) errors.push(`format_version non supportée : ${String(data.format_version)}`)
  if (typeof data.schema_version !== 'number' || data.schema_version < 2 || data.schema_version > supportedSchema) errors.push(`schema_version ${String(data.schema_version)} non prise en charge (2 à ${supportedSchema})`)
  if (typeof data.exported_at_utc !== 'string' || !ISO.test(data.exported_at_utc)) errors.push('exported_at_utc invalide')
  for (const k of ARRAYS) {
    if (!Array.isArray(data[k])) errors.push(`${k} absent`)
  }
  if (errors.length) return { ok: false, errors }

  const configIds = new Set<string>()
  ;(data.scheduler_configs as unknown[]).forEach((c, i) => {
    if (!isObj(c) || typeof c.id !== 'string' || typeof c.config_json !== 'string' || typeof c.library_version !== 'string' || typeof c.model !== 'string') return errors.push(`scheduler_configs[${i}] invalide`)
    try { JSON.parse(c.config_json) } catch { errors.push(`scheduler_configs[${i}].config_json illisible`) }
    configIds.add(c.id)
  })
  const revs = data.entry_revisions as unknown[]
  const states = data.skill_states as unknown[]
  const events = data.review_events as unknown[]
  const revIds = new Set<string>()
  revs.forEach((r, i) => {
    if (!isObj(r)) return errors.push(`entry_revisions[${i}] non objet`)
    if (typeof r.id !== 'string' || !UUID.test(r.id)) errors.push(`entry_revisions[${i}].id invalide`)
    else if (revIds.has(r.id)) errors.push(`entry_revisions[${i}].id dupliqué`)
    else revIds.add(r.id)
    if (typeof r.entry_id !== 'string' || !UUID.test(r.entry_id)) errors.push(`entry_revisions[${i}].entry_id invalide`)
    if (typeof r.simplified !== 'string' || r.simplified.trim() === '') errors.push(`entry_revisions[${i}].simplified vide`)
    if (typeof r.pinyin_canonical !== 'string') errors.push(`entry_revisions[${i}].pinyin_canonical invalide`)
    if (typeof r.source_json !== 'string') errors.push(`entry_revisions[${i}].source_json invalide`)
    if (typeof r.created_at_utc !== 'string' || !ISO.test(r.created_at_utc)) errors.push(`entry_revisions[${i}].created_at_utc invalide`)
  })
  const stateKeys = new Set<string>()
  states.forEach((s, i) => {
    if (!isObj(s)) return errors.push(`skill_states[${i}] non objet`)
    if (typeof s.entry_revision_id !== 'string' || !revIds.has(s.entry_revision_id)) errors.push(`skill_states[${i}] référence inconnue`)
    if (!SKILLS.includes(s.skill as never)) errors.push(`skill_states[${i}].skill invalide`)
    if (!AVAILABILITY.includes(s.availability as never)) errors.push(`skill_states[${i}].availability invalide`)
    const key = `${String(s.entry_revision_id)}|${String(s.skill)}`
    if (stateKeys.has(key)) errors.push(`skill_states[${i}] dupliqué`)
    stateKeys.add(key)
    if (s.scheduler_card_json !== null && typeof s.scheduler_card_json !== 'string') errors.push(`skill_states[${i}].scheduler_card_json invalide`)
    if (typeof s.scheduler_library_version !== 'string' || typeof s.scheduler_model !== 'string' || typeof s.scheduler_config_id !== 'string') errors.push(`skill_states[${i}] version scheduler absente`)
    else if (!configIds.has(s.scheduler_config_id)) errors.push(`skill_states[${i}] config scheduler inconnue : ${s.scheduler_config_id}`)
    if (typeof s.scheduler_card_json === 'string') { try { JSON.parse(s.scheduler_card_json) } catch { errors.push(`skill_states[${i}].scheduler_card_json illisible`) } }
  })
  const eventIds = new Set<string>()
  events.forEach((e, i) => {
    if (!isObj(e)) return errors.push(`review_events[${i}] non objet`)
    if (typeof e.id !== 'string' || !UUID.test(e.id)) errors.push(`review_events[${i}].id invalide`)
    else if (eventIds.has(e.id)) errors.push(`review_events[${i}].id dupliqué`)
    else eventIds.add(e.id)
    if (typeof e.entry_revision_id !== 'string' || !revIds.has(e.entry_revision_id)) errors.push(`review_events[${i}] référence inconnue`)
    if (!SKILLS.includes(e.skill as never)) errors.push(`review_events[${i}].skill invalide`)
    if (!RATINGS.includes(e.rating as never)) errors.push(`review_events[${i}].rating invalide`)
    if (typeof e.reviewed_at_utc !== 'string' || !ISO.test(e.reviewed_at_utc)) errors.push(`review_events[${i}].reviewed_at_utc invalide`)
    if (typeof e.local_date !== 'string' || !LOCAL_DATE.test(e.local_date)) errors.push(`review_events[${i}].local_date invalide`)
    if (typeof e.tz_offset_minutes !== 'number') errors.push(`review_events[${i}].tz_offset_minutes invalide`)
  })
  ;(data.audio_qualifications as unknown[]).forEach((a, i) => {
    if (!isObj(a) || typeof a.entry_revision_id !== 'string' || !revIds.has(a.entry_revision_id)) return errors.push(`audio_qualifications[${i}] référence inconnue`)
    if (a.status !== 'verified' && a.status !== 'unavailable') errors.push(`audio_qualifications[${i}].status invalide`)
    for (const f of ['voice_engine', 'voice_id', 'android_locale', 'verified_at_utc'] as const) if (typeof a[f] !== 'string') errors.push(`audio_qualifications[${i}].${f} invalide`)
  })
  const practiceIds = new Set<string>()
  ;(data.practice_events as unknown[]).forEach((p, i) => {
    if (!isObj(p) || typeof p.id !== 'string' || !UUID.test(p.id) || practiceIds.has(p.id)) return errors.push(`practice_events[${i}] id invalide/dupliqué`)
    practiceIds.add(p.id)
    if (typeof p.entry_revision_id !== 'string' || !revIds.has(p.entry_revision_id)) errors.push(`practice_events[${i}] référence inconnue`)
  })
  if (data.training_events !== undefined) {
    if (!Array.isArray(data.training_events)) errors.push('training_events invalide')
    else (data.training_events as unknown[]).forEach((t, i) => {
      if (!isObj(t) || typeof t.id !== 'string' || typeof t.entry_revision_id !== 'string' || !revIds.has(t.entry_revision_id)) errors.push(`training_events[${i}] invalide`)
    })
  }
  const keys = new Set<string>()
  ;(data.settings as unknown[]).forEach((s, i) => {
    if (!isObj(s) || typeof s.key !== 'string' || typeof s.value_json !== 'string' || keys.has(s.key)) return errors.push(`settings[${i}] invalide`)
    keys.add(s.key)
  })
  return errors.length ? { ok: false, errors } : { ok: true, backup: data as unknown as Backup }
}

/** Empreinte stable d'un contenu (ordre des lignes trié par id) pour comparer export ↔ restauration. */
export function canonicalContent(b: Omit<Backup, 'format' | 'format_version' | 'exported_at_utc' | 'schema_version'>): string {
  const sortBy = <T,>(a: T[], k: (x: T) => string) => [...a].sort((x, y) => k(x).localeCompare(k(y)))
  return JSON.stringify({
    r: sortBy(b.entry_revisions, (x) => x.id),
    s: sortBy(b.skill_states, (x) => `${x.entry_revision_id}|${x.skill}`),
    e: sortBy(b.review_events, (x) => x.id),
    a: sortBy(b.audio_qualifications, (x) => `${x.entry_revision_id}|${x.voice_engine}|${x.voice_id}|${x.android_locale}`),
    p: sortBy(b.practice_events, (x) => x.id),
    c: sortBy(b.scheduler_configs, (x) => x.id),
    k: sortBy(b.settings, (x) => x.key),
    t: sortBy(b.training_events ?? [], (x) => x.id),
  })
}
