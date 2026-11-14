/**
 * Repository SQLite (SP-C) via @capacitor-community/sqlite 8.1.1.
 * Migrations gérées par l'application (table schema_migration), pas par le plugin.
 */
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite'
import type { Backup, EntryRevisionRow, ReviewEventRow, SkillStateRow } from '../domain/backup'

export const DB_NAME = 'hanzinote'
export const SCHEMA_VERSION = 1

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
}

const sqlite = new SQLiteConnection(CapacitorSQLite)
let conn: SQLiteDBConnection | null = null

export async function openDb(): Promise<SQLiteDBConnection> {
  if (conn) return conn
  const exists = (await sqlite.isConnection(DB_NAME, false)).result
  conn = exists ? await sqlite.retrieveConnection(DB_NAME, false) : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
  await conn.open()
  await conn.execute('PRAGMA foreign_keys = ON;', false)
  await migrate(conn)
  return conn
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
}

export async function schemaVersion(): Promise<number> {
  const db = await openDb()
  const r = await db.query('SELECT MAX(version) AS v FROM schema_migration')
  return Number((r.values?.[0] as { v: number }).v)
}

export async function count(table: 'entry_revision' | 'skill_state' | 'review_event', where = '', values: unknown[] = []): Promise<number> {
  const db = await openDb()
  const r = await db.query(`SELECT COUNT(*) AS n FROM ${table} ${where}`, values)
  return Number((r.values?.[0] as { n: number }).n)
}

export async function insertEntryWithStates(rev: EntryRevisionRow, states: SkillStateRow[]) {
  const db = await openDb()
  await db.executeTransaction([
    insertTask('entry_revision', rev),
    ...states.map((s) => insertTask('skill_state', s)),
  ])
}

export async function getSkillState(revId: string, skill: string): Promise<SkillStateRow | null> {
  const db = await openDb()
  const r = await db.query('SELECT * FROM skill_state WHERE entry_revision_id = ? AND skill = ?', [revId, skill])
  return (r.values?.[0] as SkillStateRow | undefined) ?? null
}

export type ReviewWriteResult = 'committed' | 'duplicate'

/**
 * FR-SRS-03 / FR-DATA-01 : événement + nouvel état dans UNE transaction.
 * Idempotent sur event.id : une 2e soumission ne modifie rien.
 */
export async function recordReview(event: ReviewEventRow, newState: Pick<SkillStateRow, 'scheduler_card_json' | 'due_at_utc' | 'updated_at_utc'>, opts: { injectFailure?: boolean } = {}): Promise<ReviewWriteResult> {
  const db = await openDb()
  const exists = async () => (await db.query('SELECT 1 FROM review_event WHERE id = ?', [event.id])).values?.length ?? 0
  if (await exists()) return 'duplicate'
  try {
    await db.executeTransaction([
      insertTask('review_event', event),
      {
        statement: 'UPDATE skill_state SET scheduler_card_json = ?, due_at_utc = ?, updated_at_utc = ?, availability = ? WHERE entry_revision_id = ? AND skill = ?',
        values: [newState.scheduler_card_json, newState.due_at_utc, newState.updated_at_utc, opts.injectFailure ? 'INVALID_FOR_TEST' : 'active', event.entry_revision_id, event.skill],
      },
    ])
    return 'committed'
  } catch (e) {
    // Double tap concurrent : l'autre appel a commité entre-temps.
    if (await exists()) return 'duplicate'
    throw e
  }
}

/** Variante API explicite begin/run/commit pour tester le scénario de l'issue #700. */
export async function recordReviewExplicitTx(event: ReviewEventRow, injectFailure: boolean) {
  const db = await openDb()
  await db.beginTransaction()
  try {
    const t = insertTask('review_event', event)
    await db.run(t.statement, t.values, false)
    if (injectFailure) await db.run("UPDATE skill_state SET availability = 'INVALID_FOR_TEST' WHERE entry_revision_id = ?", [event.entry_revision_id], false)
    await db.commitTransaction()
  } catch (e) {
    const active = (await db.isTransactionActive()).result
    if (active) await db.rollbackTransaction()
    throw Object.assign(e as Error, { txWasActiveAfterFailure: active })
  }
}

export async function dumpAll(): Promise<Pick<Backup, 'entry_revisions' | 'skill_states' | 'review_events'>> {
  const db = await openDb()
  const q = async <T,>(sql: string) => ((await db.query(sql)).values ?? []) as T[]
  return {
    entry_revisions: await q<EntryRevisionRow>('SELECT * FROM entry_revision'),
    skill_states: await q<SkillStateRow>('SELECT * FROM skill_state'),
    review_events: await q<ReviewEventRow>('SELECT * FROM review_event'),
  }
}

export async function isBlank(): Promise<boolean> {
  return (await count('entry_revision')) === 0 && (await count('review_event')) === 0
}

/** FR-BACKUP-02 : restauration sur base vierge, en une transaction. */
export async function restoreIntoBlank(b: Backup) {
  if (!(await isBlank())) throw new Error('Base non vierge : restauration refusée (P0)')
  const db = await openDb()
  await db.executeTransaction([
    ...b.entry_revisions.map((r) => insertTask('entry_revision', r)),
    ...b.skill_states.map((s) => insertTask('skill_state', s)),
    ...b.review_events.map((e) => insertTask('review_event', e)),
  ])
}

/** Réservé au banc d'essai M0. */
export async function wipeForProbe() {
  const db = await openDb()
  await db.executeTransaction([{ statement: 'DELETE FROM review_event' }, { statement: 'DELETE FROM skill_state' }, { statement: 'DELETE FROM entry_revision' }])
}

function insertTask(table: string, row: object) {
  const cols = Object.keys(row)
  return {
    statement: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    values: Object.values(row) as unknown[],
  }
}
