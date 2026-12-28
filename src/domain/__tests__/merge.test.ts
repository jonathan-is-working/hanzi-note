import { describe, expect, it } from 'vitest'
import type { EntryRevisionRow } from '../backup'
import { planMerge } from '../merge'

const row = (id: string, simplified: string, archived: string | null = null, entry = id): EntryRevisionRow => ({
  id, entry_id: entry, simplified, traditional: null, pinyin_canonical: 'xue2', meaning_fr: 'sens', meaning_en: null, notes: null,
  source_json: '{}', created_at_utc: '2026-01-01T00:00:00.000Z', archived_at_utc: archived,
})

describe('additive restore', () => {
  it('adds only the words the notebook lacks', () => {
    const p = planMerge([row('a', '学')], [row('a', '学'), row('x', '学'), row('b', '生'), row('c', '生'), row('d', '老', 'archived')])
    expect(p.insert.map((r) => r.id)).toEqual(['b']); expect(p.revive).toEqual([])
  })
  it('brings back a deleted word that is still archived', () => {
    expect(planMerge([row('a', '学', 'archived')], [row('a', '学')])).toEqual({ insert: [], revive: ['a'] })
  })
  it('keeps the current version of a word edited since the backup', () => {
    expect(planMerge([row('a', '学', 'archived', 'e'), row('a2', '生', null, 'e')], [row('a', '学', null, 'e')])).toEqual({ insert: [], revive: [] })
  })
})
