/**
 * SQLite repository on @capacitor-community/sqlite 8.1.1.
 * Migrations are managed by the app (schema_migration table).
 *
 * Constraints:
 * - the connection rejects a concurrent second transaction → every write
 *   goes through the `exclusive` queue;
 * - event + state in ONE transaction (executeTransaction), idempotent on event.id.
 */
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite'
import type { Backup, EntryRevisionRow, ReviewEventRow, SkillStateRow } from '../domain/backup'
import type { AudioQualificationRow } from '../domain/audio'
import { planMerge } from '../domain/merge'
import { t } from '../i18n'
import * as F from '../domain/fsrs'

export const DB_NAME = 'hanzinote'
export const SCHEMA_VERSION = 3

const MIGRATIONS: Record<number, string> = {
  1: `
CREATE TABLE IF NOT EXISTS entry_revision (
  id TEXT PRIMARY KEY NOT NULL,
  entry_id TEXT NOT NULL,
  simplified TEXT NOT NULL CHECK (length(simplified) > 0),
  traditional TEXT,
  pinyin_canonical TEXT NOT NULL,
  meaning_fr TEXT, meaning_en TEXT, notes TEXT,
  source_json TEXT NOT NULL,
  created_at_utc TEXT NOT NULL,
  archived_at_utc TEXT
);
CREATE TABLE IF NOT EXISTS skill_state (
  entry_revision_id TEXT NOT NULL REFERENCES entry_revision(id) ON DELETE RESTRICT,
  skill TEXT NOT NULL CHECK (skill IN ('reading','listening','writing')),
  availability TEXT NOT NULL CHECK (availability IN ('not_introduced','active','blocked_audio','blocked_content')),
  scheduler_card_json TEXT,
  due_at_utc TEXT,
  scheduler_library_version TEXT NOT NULL,
  scheduler_model TEXT NOT NULL,
  scheduler_config_id TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL,
  PRIMARY KEY (entry_revision_id, skill)
);
CREATE TABLE IF NOT EXISTS review_event (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  entry_revision_id TEXT NOT NULL REFERENCES entry_revision(id) ON DELETE RESTRICT,
  skill TEXT NOT NULL CHECK (skill IN ('reading','listening','writing')),
  exercise_type TEXT NOT NULL,
  evaluation_method TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('again','hard','good','easy')),
  autonomy_declared INTEGER NOT NULL,
  solution_revealed_early INTEGER NOT NULL,
  reviewed_at_utc TEXT NOT NULL,
  local_date TEXT NOT NULL,
  tz_offset_minutes INTEGER NOT NULL,
  scheduler_library_version TEXT NOT NULL,
  scheduler_model TEXT NOT NULL,
  schema_version INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_skill_due ON skill_state(skill, due_at_utc);
CREATE INDEX IF NOT EXISTS idx_event_rev_skill ON review_event(entry_revision_id, skill);
CREATE INDEX IF NOT EXISTS idx_event_local_date ON review_event(local_date);
CREATE TABLE IF NOT EXISTS app_setting (key TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL);
`,
  2: `
CREATE TABLE IF NOT EXISTS scheduler_config (
  id TEXT PRIMARY KEY NOT NULL,
  library TEXT NOT NULL, library_version TEXT NOT NULL, model TEXT NOT NULL,
  config_json TEXT NOT NULL, created_at_utc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audio_qualification (
  entry_revision_id TEXT NOT NULL REFERENCES entry_revision(id) ON DELETE RESTRICT,
  voice_engine TEXT NOT NULL, voice_id TEXT NOT NULL, android_locale TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified','unavailable')),
  audio_source TEXT NOT NULL CHECK (audio_source IN ('tts')),
  verified_at_utc TEXT NOT NULL,
  PRIMARY KEY (entry_revision_id, voice_engine, voice_id, android_locale)
);
CREATE TABLE IF NOT EXISTS practice_event (
  id TEXT PRIMARY KEY NOT NULL,
  entry_revision_id TEXT NOT NULL REFERENCES entry_revision(id) ON DELETE RESTRICT,
  character TEXT NOT NULL,
  activity TEXT NOT NULL CHECK (activity IN ('guided_strokes')),
  mistakes INTEGER,
  created_at_utc TEXT NOT NULL
);
`,
  3: `
ALTER TABLE entry_revision ADD COLUMN theme TEXT;
CREATE TABLE IF NOT EXISTS training_event (
  id TEXT PRIMARY KEY NOT NULL,
  entry_revision_id TEXT NOT NULL REFERENCES entry_revision(id) ON DELETE RESTRICT,
  mode TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at_utc TEXT NOT NULL,
  local_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_training_date ON training_event(local_date);
`,
}

const sqlite = new SQLiteConnection(CapacitorSQLite)
let conn: SQLiteDBConnection | null = null
let opening: Promise<SQLiteDBConnection> | null = null

let writeQueue: Promise<unknown> = Promise.resolve()
function exclusive<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  return (...args: A): Promise<R> => {
    const next = writeQueue.then(() => fn(...args))
    writeQueue = next.catch(() => undefined)
    return next
  }
}

export function openDb(): Promise<SQLiteDBConnection> {
  if (conn) return Promise.resolve(conn)
  opening ??= (async () => {
    const exists = (await sqlite.isConnection(DB_NAME, false)).result
    const c = exists ? await sqlite.retrieveConnection(DB_NAME, false) : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
    await c.open()
    await c.execute('PRAGMA foreign_keys = ON;', false)
    await migrate(c)
    conn = c
    return c
  })()
  opening.catch(() => { opening = null })
  return opening
}

async function migrate(db: SQLiteDBConnection) {
  await db.execute('CREATE TABLE IF NOT EXISTS schema_migration (version INTEGER PRIMARY KEY NOT NULL, applied_at_utc TEXT NOT NULL);', false)
  const res = await db.query('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migration')
  const current = Number((res.values?.[0] as { v: number } | undefined)?.v ?? 0)
  for (let v = current + 1; v <= SCHEMA_VERSION; v++) {
    const statements = MIGRATIONS[v]!.split(';').map((s) => s.trim()).filter(Boolean)
    await db.executeTransaction([
      ...statements.map((statement) => ({ statement })),
      { statement: 'INSERT INTO schema_migration (version, applied_at_utc) VALUES (?, ?)', values: [v, new Date().toISOString()] },
    ])
  }
  // Frozen, identified scheduler configuration (FR-SRS-02).
  await db.run('INSERT OR IGNORE INTO scheduler_config (id, library, library_version, model, config_json, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)',
    [F.SCHEDULER_CONFIG_ID, F.SCHEDULER_LIBRARY, F.SCHEDULER_LIBRARY_VERSION, F.SCHEDULER_MODEL, JSON.stringify(F.SCHEDULER_CONFIG), new Date().toISOString()])
}

async function all<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const db = await openDb()
  return ((await db.query(sql, values)).values ?? []) as T[]
}

export async function schemaVersion(): Promise<number> {
  return Number((await all<{ v: number }>('SELECT MAX(version) AS v FROM schema_migration'))[0]!.v)
}

function insertTask(table: string, row: object, verb = 'INSERT') {
  const cols = Object.keys(row)
  return { statement: `${verb} INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, values: Object.values(row) as unknown[] }
}

// ---------------------------------------------------------------- entries

export type NewEntry = Omit<EntryRevisionRow, 'id' | 'entry_id' | 'created_at_utc' | 'archived_at_utc'>

function freshStates(revId: string, now: string): SkillStateRow[] {
  return (['reading', 'writing', 'listening'] as const).map((skill) => ({
    entry_revision_id: revId, skill, availability: 'not_introduced', scheduler_card_json: null, due_at_utc: null,
    scheduler_library_version: F.SCHEDULER_LIBRARY_VERSION, scheduler_model: F.SCHEDULER_MODEL, scheduler_config_id: F.SCHEDULER_CONFIG_ID, updated_at_utc: now,
  }))
}

function entryTasks(e: NewEntry, entryId: string = crypto.randomUUID()) {
  const now = new Date().toISOString()
  const rev: EntryRevisionRow = { ...e, id: crypto.randomUUID(), entry_id: entryId, created_at_utc: now, archived_at_utc: null }
  return { rev, tasks: [insertTask('entry_revision', rev), ...freshStates(rev.id, now).map((s) => insertTask('skill_state', s))] }
}

/** Adds one or more entries (import) in ONE transaction. */
export const addEntries = exclusive(async (entries: NewEntry[]): Promise<EntryRevisionRow[]> => {
  const db = await openDb()
  const built = entries.map((e) => entryTasks(e))
  if (built.length) await db.executeTransaction(built.flatMap((b) => b.tasks))
  return built.map((b) => b.rev)
})

export async function listEntries(): Promise<EntryRevisionRow[]> {
  return all<EntryRevisionRow>('SELECT * FROM entry_revision WHERE archived_at_utc IS NULL ORDER BY created_at_utc, id')
}

export async function getEntry(revId: string): Promise<EntryRevisionRow | null> {
  return (await all<EntryRevisionRow>('SELECT * FROM entry_revision WHERE id = ?', [revId]))[0] ?? null
}

export async function entryHistory(entryId: string): Promise<Array<EntryRevisionRow & { events: number }>> {
  return all('SELECT r.*, (SELECT COUNT(*) FROM review_event e WHERE e.entry_revision_id = r.id) AS events FROM entry_revision r WHERE r.entry_id = ? ORDER BY r.created_at_utc', [entryId])
}

/** Non-substantive edit: notes only, SRS state kept. */
export const updateNotes = exclusive(async (revId: string, notes: string | null) => {
  const db = await openDb()
  await db.run('UPDATE entry_revision SET notes = ? WHERE id = ?', [notes, revId])
})

/**
 * Substantive edit (FR-FLOW-03): new entry revision with SRS state
 * reset; the previous one is archived with its timestamped history.
 */
export const reviseEntry = exclusive(async (oldRevId: string, next: NewEntry): Promise<EntryRevisionRow> => {
  const db = await openDb()
  const old = (await db.query('SELECT entry_id FROM entry_revision WHERE id = ? AND archived_at_utc IS NULL', [oldRevId])).values?.[0] as { entry_id: string } | undefined
  if (!old) throw new Error(t('entry.missing'))
  const built = entryTasks(next, old.entry_id)
  await db.executeTransaction([{ statement: 'UPDATE entry_revision SET archived_at_utc = ? WHERE id = ?', values: [new Date().toISOString(), oldRevId] }, ...built.tasks])
  return built.rev
})

/** Confirmed delete: archive when history exists (FK RESTRICT), hard delete otherwise. */
export const deleteEntry = exclusive(async (revId: string): Promise<'archived' | 'deleted'> => {
  const db = await openDb()
  const res = await db.query('SELECT (SELECT COUNT(*) FROM review_event WHERE entry_revision_id = ?) + (SELECT COUNT(*) FROM practice_event WHERE entry_revision_id = ?) + (SELECT COUNT(*) FROM audio_qualification WHERE entry_revision_id = ?) AS n', [revId, revId, revId])
  const tr = await db.query('SELECT COUNT(*) AS n FROM training_event WHERE entry_revision_id = ?', [revId])
  const hist = Number((res.values?.[0] as { n: number } | undefined)?.n ?? 0) + Number((tr.values?.[0] as { n: number } | undefined)?.n ?? 0)
  if (hist > 0) {
    await db.run('UPDATE entry_revision SET archived_at_utc = ? WHERE id = ?', [new Date().toISOString(), revId])
    return 'archived'
  }
  await db.executeTransaction([{ statement: 'DELETE FROM skill_state WHERE entry_revision_id = ?', values: [revId] }, { statement: 'DELETE FROM entry_revision WHERE id = ?', values: [revId] }])
  return 'deleted'
})

/** Deletes every word of the given themes in ONE transaction (same archive / hard delete rule as deleteEntry). */
export const deleteThemes = exclusive(async (themes: string[]) => {
  if (!themes.length) return
  const db = await openDb()
  const target = `archived_at_utc IS NULL AND theme IN (${themes.map(() => '?').join(', ')})`
  const history = ['review_event', 'practice_event', 'training_event', 'audio_qualification'].map((x) => `SELECT entry_revision_id FROM ${x}`).join(' UNION ')
  await db.executeTransaction([
    { statement: `UPDATE entry_revision SET archived_at_utc = ? WHERE ${target} AND id IN (${history})`, values: [new Date().toISOString(), ...themes] },
    { statement: `DELETE FROM skill_state WHERE entry_revision_id IN (SELECT id FROM entry_revision WHERE ${target})`, values: themes },
    { statement: `DELETE FROM entry_revision WHERE ${target}`, values: themes },
  ])
})

// ---------------------------------------------------------------- SRS

export async function listStates(): Promise<SkillStateRow[]> {
  return all<SkillStateRow>('SELECT s.* FROM skill_state s JOIN entry_revision r ON r.id = s.entry_revision_id WHERE r.archived_at_utc IS NULL')
}

export async function getSkillState(revId: string, skill: string): Promise<SkillStateRow | null> {
  return (await all<SkillStateRow>('SELECT * FROM skill_state WHERE entry_revision_id = ? AND skill = ?', [revId, skill]))[0] ?? null
}

export async function reviewedOn(localDate: string): Promise<Set<string>> {
  return new Set((await all<{ id: string }>('SELECT DISTINCT entry_revision_id AS id FROM review_event WHERE local_date = ?', [localDate])).map((r) => r.id))
}

/** Every grade, oldest first. */
export async function gradeHistory() {
  return all<{ entry_revision_id: string; skill: string; rating: string }>('SELECT entry_revision_id, skill, rating FROM review_event ORDER BY reviewed_at_utc')
}

export async function activityEvents(sinceLocalDate: string) {
  return all<{ entry_revision_id: string; skill: string; local_date: string }>('SELECT entry_revision_id, skill, local_date FROM review_event WHERE local_date >= ?', [sinceLocalDate])
}

export async function eventsFor(revId: string): Promise<ReviewEventRow[]> {
  return all<ReviewEventRow>('SELECT * FROM review_event WHERE entry_revision_id = ? ORDER BY reviewed_at_utc', [revId])
}

export async function practiceCount(revId: string): Promise<number> {
  return Number((await all<{ n: number }>('SELECT COUNT(*) AS n FROM practice_event WHERE entry_revision_id = ?', [revId]))[0]!.n)
}

export type ReviewWriteResult = 'committed' | 'duplicate'

/** Stored on first use, so that exported backups always describe the configurations they refer to. */
const configTask = (pace: F.Pace) => insertTask('scheduler_config', {
  id: F.PACES[pace].id, library: F.SCHEDULER_LIBRARY, library_version: F.SCHEDULER_LIBRARY_VERSION, model: F.SCHEDULER_MODEL,
  config_json: JSON.stringify(F.PACES[pace].config), created_at_utc: new Date().toISOString(),
}, 'INSERT OR IGNORE')

/** Recomputes every card scheduled at another pace by replaying its history. Events are left untouched. */
export const rescheduleAll = exclusive(async (pace: F.Pace, replay: (history: ReviewEventRow[]) => { scheduler_card_json: string; due_at_utc: string } | null): Promise<void> => {
  const { id } = F.PACES[pace]
  const stale = await all<SkillStateRow>('SELECT * FROM skill_state WHERE scheduler_card_json IS NOT NULL AND scheduler_config_id <> ?', [id])
  if (!stale.length) return
  const history = new Map<string, ReviewEventRow[]>()
  for (const e of await all<ReviewEventRow>('SELECT * FROM review_event ORDER BY reviewed_at_utc')) {
    const k = `${e.entry_revision_id}|${e.skill}`
    ;(history.get(k) ?? history.set(k, []).get(k)!).push(e)
  }
  const db = await openDb()
  await db.executeTransaction([configTask(pace), ...stale.map((s) => {
    const next = replay(history.get(`${s.entry_revision_id}|${s.skill}`) ?? []) ?? s
    return { statement: 'UPDATE skill_state SET scheduler_card_json = ?, due_at_utc = ?, scheduler_config_id = ? WHERE entry_revision_id = ? AND skill = ?', values: [next.scheduler_card_json, next.due_at_utc, id, s.entry_revision_id, s.skill] as unknown[] }
  })])
})

/**
 * FR-SRS-03 / FR-DATA-01: event + new state in ONE transaction;
 * idempotent on event.id. The skill becomes active (introduced).
 */
export const recordReview = exclusive(async (event: ReviewEventRow, next: { scheduler_card_json: string; due_at_utc: string }, pace: F.Pace): Promise<ReviewWriteResult> => {
  const db = await openDb()
  const exists = async () => ((await db.query('SELECT 1 FROM review_event WHERE id = ?', [event.id])).values?.length ?? 0) > 0
  if (await exists()) return 'duplicate'
  try {
    await db.executeTransaction([
      configTask(pace),
      insertTask('review_event', event),
      {
        statement: "UPDATE skill_state SET scheduler_card_json = ?, due_at_utc = ?, updated_at_utc = ?, availability = 'active', scheduler_library_version = ?, scheduler_model = ?, scheduler_config_id = ? WHERE entry_revision_id = ? AND skill = ?",
        values: [next.scheduler_card_json, next.due_at_utc, event.reviewed_at_utc, F.SCHEDULER_LIBRARY_VERSION, F.SCHEDULER_MODEL, F.PACES[pace].id, event.entry_revision_id, event.skill],
      },
    ])
    return 'committed'
  } catch (e) {
    if (await exists()) return 'duplicate'
    throw e
  }
})

/** Guided practice: diagnostic only, NEVER touches skill_state (FR-RATE-02). */
export const recordPractice = exclusive(async (revId: string, character: string, mistakes: number) => {
  const db = await openDb()
  await db.run('INSERT INTO practice_event (id, entry_revision_id, character, activity, mistakes, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)', [crypto.randomUUID(), revId, character, 'guided_strokes', mistakes, new Date().toISOString()])
})

/** Integrity check: for each state, card reps == number of events for that skill. */
export async function integrityCheck(): Promise<{ checked: number; mismatches: Array<{ entry_revision_id: string; skill: string; reps: number; events: number }> }> {
  const rows = await all<{ entry_revision_id: string; skill: string; scheduler_card_json: string | null; events: number }>(
    'SELECT s.entry_revision_id, s.skill, s.scheduler_card_json, (SELECT COUNT(*) FROM review_event e WHERE e.entry_revision_id = s.entry_revision_id AND e.skill = s.skill) AS events FROM skill_state s')
  const mismatches = []
  for (const r of rows) {
    const reps = r.scheduler_card_json ? F.deserializeCard(r.scheduler_card_json).reps : 0
    if (reps !== Number(r.events)) mismatches.push({ entry_revision_id: r.entry_revision_id, skill: r.skill, reps, events: Number(r.events) })
  }
  return { checked: rows.length, mismatches }
}

// ---------------------------------------------------------------- audio

export async function listAudioQualifications(): Promise<AudioQualificationRow[]> {
  return all<AudioQualificationRow>('SELECT * FROM audio_qualification')
}

export const setAudioQualification = exclusive(async (row: AudioQualificationRow) => {
  const db = await openDb()
  const t = insertTask('audio_qualification', row, 'INSERT OR REPLACE')
  await db.run(t.statement, t.values)
})

export const clearAudioQualification = exclusive(async (revId: string, v: { voice_engine: string; voice_id: string; android_locale: string }) => {
  const db = await openDb()
  await db.run('DELETE FROM audio_qualification WHERE entry_revision_id = ? AND voice_engine = ? AND voice_id = ? AND android_locale = ?', [revId, v.voice_engine, v.voice_id, v.android_locale])
})

// ---------------------------------------------------------------- settings

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = (await all<{ value_json: string }>('SELECT value_json FROM app_setting WHERE key = ?', [key]))[0]
  return r ? (JSON.parse(r.value_json) as T) : fallback
}

export const setSetting = exclusive(async (key: string, value: unknown) => {
  const db = await openDb()
  await db.run('INSERT OR REPLACE INTO app_setting (key, value_json) VALUES (?, ?)', [key, JSON.stringify(value)])
})

// ---------------------------------------------------------------- sauvegarde

export async function dumpAll(): Promise<Omit<Backup, 'format' | 'format_version' | 'exported_at_utc' | 'schema_version'>> {
  return {
    entry_revisions: await all('SELECT * FROM entry_revision'),
    skill_states: await all('SELECT * FROM skill_state'),
    review_events: await all('SELECT * FROM review_event'),
    audio_qualifications: await all('SELECT * FROM audio_qualification'),
    practice_events: await all('SELECT * FROM practice_event'),
    training_events: await all('SELECT * FROM training_event'),
    scheduler_configs: await all('SELECT * FROM scheduler_config'),
    settings: await all('SELECT * FROM app_setting'),
  }
}

export async function isBlank(): Promise<boolean> {
  return Number((await all<{ n: number }>('SELECT (SELECT COUNT(*) FROM entry_revision) + (SELECT COUNT(*) FROM review_event) AS n'))[0]!.n) === 0
}

/**
 * Restore (FR-BACKUP-02): wipe + load in ONE transaction;
 * on failure, rollback → previous state intact.
 */
export const replaceAllWith = exclusive(async (b: Backup) => {
  const db = await openDb()
  const tables = ['training_event', 'practice_event', 'audio_qualification', 'review_event', 'skill_state', 'entry_revision', 'app_setting', 'scheduler_config'] as const
  await db.executeTransaction([
    ...tables.map((t) => ({ statement: `DELETE FROM ${t}` })),
    ...b.scheduler_configs.map((c) => insertTask('scheduler_config', c)),
    // The current configuration must always exist (new cards after a restore).
    { statement: 'INSERT OR IGNORE INTO scheduler_config (id, library, library_version, model, config_json, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)',
      values: [F.SCHEDULER_CONFIG_ID, F.SCHEDULER_LIBRARY, F.SCHEDULER_LIBRARY_VERSION, F.SCHEDULER_MODEL, JSON.stringify(F.SCHEDULER_CONFIG), new Date().toISOString()] },
    ...b.entry_revisions.map((r) => insertTask('entry_revision', r)),
    ...b.skill_states.map((s) => insertTask('skill_state', s)),
    ...b.review_events.map((e) => insertTask('review_event', e)),
    ...b.audio_qualifications.map((a) => insertTask('audio_qualification', a)),
    ...b.practice_events.map((p) => insertTask('practice_event', p)),
    ...(b.training_events ?? []).map((t) => insertTask('training_event', t)),
    ...b.settings.map((s) => insertTask('app_setting', s)),
  ])
})

/**
 * Additive restore: adds the words of a backup that the notebook lacks, with
 * their progress, in ONE transaction. Current words and settings are untouched.
 */
export const mergeWith = exclusive(async (b: Backup): Promise<number> => {
  const db = await openDb()
  const current = ((await db.query('SELECT * FROM entry_revision')).values ?? []) as EntryRevisionRow[]
  const plan = planMerge(current, b.entry_revisions)
  const ids = new Set(plan.insert.map((r) => r.id))
  const mine = <T extends { entry_revision_id: string }>(rows: T[]) => rows.filter((r) => ids.has(r.entry_revision_id))
  const tasks = [
    ...plan.revive.map((id) => ({ statement: 'UPDATE entry_revision SET archived_at_utc = NULL WHERE id = ?', values: [id] as unknown[] })),
    ...b.scheduler_configs.map((c) => insertTask('scheduler_config', c, 'INSERT OR IGNORE')),
    ...plan.insert.map((r) => insertTask('entry_revision', r)),
    ...mine(b.skill_states).map((s) => insertTask('skill_state', s)),
    ...mine(b.review_events).map((e) => insertTask('review_event', e)),
    ...mine(b.audio_qualifications).map((a) => insertTask('audio_qualification', a)),
    ...mine(b.practice_events).map((p) => insertTask('practice_event', p)),
    ...mine(b.training_events ?? []).map((x) => insertTask('training_event', x)),
  ]
  if (tasks.length) await db.executeTransaction(tasks)
  return plan.insert.length + plan.revive.length
})

// ---------------------------------------------------------------- free training (outside SRS)

export const recordTraining = exclusive(async (revId: string, mode: string, correct: boolean, at: Date, localDate: string) => {
  const db = await openDb()
  await db.run('INSERT INTO training_event (id, entry_revision_id, mode, correct, created_at_utc, local_date) VALUES (?, ?, ?, ?, ?, ?)', [crypto.randomUUID(), revId, mode, correct ? 1 : 0, at.toISOString(), localDate])
})

export async function trainingByDay(sinceLocalDate: string) {
  return all<{ local_date: string; n: number }>('SELECT local_date, COUNT(*) AS n FROM training_event WHERE local_date >= ? GROUP BY local_date', [sinceLocalDate])
}

export async function reviewsByDay(sinceLocalDate: string) {
  return all<{ local_date: string; n: number }>('SELECT local_date, COUNT(*) AS n FROM review_event WHERE local_date >= ? GROUP BY local_date', [sinceLocalDate])
}
