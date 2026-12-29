import { describe, expect, it } from 'vitest'
import { gradeBook, isGood, masteryOf, requeue } from '../mastery'
import { buildQueue, type StateView } from '../reviewPolicy'

const ev = (id: string, skill: string, ...ratings: string[]) => ratings.map((rating) => ({ entry_revision_id: id, skill, rating }))

describe('mastery', () => {
  const book = gradeBook([
    ...ev('ok', 'reading', 'again', 'good'), ...ev('ok', 'writing', 'easy'),
    ...ev('bad', 'reading', 'good'), ...ev('bad', 'writing', 'again', 'hard'),
    ...ev('worse', 'reading', 'again', 'again', 'again'),
    ...ev('half', 'reading', 'good'),
  ])
  it('uses the latest grade: good, hard (most missed first) and unseen', () => {
    const m = masteryOf(['ok', 'bad', 'worse', 'half', 'none'], book, false)
    expect(m.good).toBe(1); expect(m.unseen).toBe(2)
    expect(m.hard).toEqual([{ id: 'worse', skills: ['reading'], misses: 3 }, { id: 'bad', skills: ['writing'], misses: 1 }])
  })
  it('listening counts only when a voice is available', () => {
    expect(masteryOf(['ok'], book, true)).toMatchObject({ good: 0, unseen: 1 })
  })
  it('weak-only session: only weak cards, hardest first, even when not due', () => {
    const now = new Date('2026-12-29T10:00:00Z')
    const st = (id: string, skill: StateView['skill']): StateView => ({ entry_revision_id: id, skill, availability: 'active', due_at_utc: '2026-12-30T10:00:00Z', hasCard: true })
    const input = { entries: ['ok', 'bad', 'worse'].map((id) => ({ id, created_at_utc: '2026-12-01T00:00:00Z', hasMeaning: true })), states: [st('ok', 'reading'), st('bad', 'writing'), st('worse', 'reading')], audioVerified: new Set<string>(), now, weak: ['worse|reading', 'bad|writing'] }
    expect(buildQueue({ ...input, weakOnly: true }).queue.map((q) => q.entry_revision_id)).toEqual(['worse', 'bad'])
    expect(buildQueue(input).queue.map((q) => [q.entry_revision_id, q.kind])).toEqual([['worse', 'weak'], ['bad', 'weak'], ['ok', 'ahead']])
  })
})

describe('requeue', () => {
  it('brings a missed card back a few cards later, or last', () => {
    expect(requeue(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 0, 'a')).toEqual(['a', 'b', 'c', 'd', 'e', 'a', 'f', 'g'])
    expect(requeue(['a', 'b'], 1, 'b')).toEqual(['a', 'b', 'b'])
  })
  it('a session ends only once every card is Good', () => {
    let q = ['a', 'b', 'c'], i = 0; const left: Record<string, number> = { a: 2, b: 0, c: 1 }; let good = 0
    while (i < q.length) { const x = q[i]!; const g = left[x]!-- > 0 ? 'again' : 'good'; if (isGood(g)) good++; else q = requeue(q, i, x); i++ }
    expect(good).toBe(3); expect(q).toHaveLength(6)
  })
})
