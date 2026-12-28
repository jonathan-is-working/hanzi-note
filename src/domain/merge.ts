import type { EntryRevisionRow } from './backup'
import { duplicateKey } from './lexicon'

/**
 * Words of a backup missing from the notebook: `insert` = unknown here,
 * `revive` = still stored here but archived (deleted by the user).
 */
export function planMerge(current: EntryRevisionRow[], incoming: EntryRevisionRow[]): { insert: EntryRevisionRow[]; revive: string[] } {
  const known = new Set(current.map((r) => r.id))
  const activeKeys = new Set(current.filter((r) => !r.archived_at_utc).map(duplicateKey))
  const activeEntries = new Set(current.filter((r) => !r.archived_at_utc).map((r) => r.entry_id))
  const insert: EntryRevisionRow[] = []
  const revive: string[] = []
  for (const r of incoming) {
    const key = duplicateKey(r)
    // Same entry_id still active = the word was edited since the backup: keep the current version.
    if (r.archived_at_utc || activeKeys.has(key) || activeEntries.has(r.entry_id)) continue
    activeKeys.add(key); activeEntries.add(r.entry_id)
    if (known.has(r.id)) revive.push(r.id)
    else insert.push(r)
  }
  return { insert, revive }
}
