import { describe, expect, it } from 'vitest'
import { allowedGrades, buildQueue, localDateOf, type EntryView, type StateView } from '../reviewPolicy'

const NOW = new Date('2026-11-14T10:00:00.000Z')
const entry = (id: string, hasMeaning = true): EntryView => ({ id, created_at_utc: `2026-11-01T00:00:0${id.length % 10}.000Z`, hasMeaning })
const st = (id: string, skill: StateView['skill'], due: string | null, availability: StateView['availability'] = due ? 'active' : 'not_introduced'): StateView =>
  ({ entry_revision_id: id, skill, availability, due_at_utc: due, hasCard: due !== null })
const all3 = (id: string, r: string | null, w: string | null, l: string | null = null) => [st(id, 'reading', r), st(id, 'writing', w), st(id, 'listening', l)]

describe('buildQueue', () => {
  it('puts due items first, one skill per entry, skills interleaved', () => {
    const { queue } = buildQueue({
      entries: [entry('a'), entry('b'), entry('c')],
      states: [...all3('a', '2026-11-13T00:00:00Z', '2026-11-12T00:00:00Z'), ...all3('b', '2026-11-10T00:00:00Z', null), ...all3('c', null, '2026-11-14T09:00:00Z')],
      audioVerified: new Set(), now: NOW,
    })
    expect(queue).toEqual([
      { entry_revision_id: 'b', skill: 'reading', kind: 'due' },
      { entry_revision_id: 'a', skill: 'writing', kind: 'due' },
      { entry_revision_id: 'c', skill: 'writing', kind: 'due' },
    ])
  })
  it('AT-09: Listening without audio is blocked, never due; with audio it is due', () => {
    const base = { entries: [entry('a')], states: all3('a', null, null, '2026-11-01T00:00:00Z').map((s) => s.skill === 'listening' ? { ...s, availability: 'active' as const } : s), now: NOW }
    const blocked = buildQueue({ ...base, audioVerified: new Set() })
    expect(blocked.queue.some((q) => q.skill === 'listening')).toBe(false); expect(blocked.counts.blockedAudio).toBe(1); expect(blocked.counts.due.listening).toBe(0)
    expect(buildQueue({ ...base, audioVerified: new Set(['a']) }).queue).toEqual([{ entry_revision_id: 'a', skill: 'listening', kind: 'due' }])
  })
  it('no meaning: blocked_content for every skill', () => {
    const r = buildQueue({ entries: [entry('a', false)], states: all3('a', null, null), audioVerified: new Set(['a']), now: NOW })
    expect(r.queue).toEqual([]); expect(r.counts.blockedContent).toBe(3)
  })
  it('has no daily cap on new words, Reading first', () => {
    const ids = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7']
    const r = buildQueue({ entries: ids.map((i) => entry(i)), states: ids.flatMap((i) => all3(i, null, null)), audioVerified: new Set(), now: NOW })
    expect(r.queue).toHaveLength(7)
    expect(r.queue.every((q) => q.skill === 'reading' && q.kind === 'new')).toBe(true)
    expect(r.counts.newEligible).toBe(7)
  })
  it('new writing (reading already introduced) alternates with new reading', () => {
    const r = buildQueue({ entries: ['a', 'b', 'c'].map((i) => entry(i)), states: [...all3('a', '2026-11-20T00:00:00Z', null), ...all3('b', null, null), ...all3('c', null, null)], audioVerified: new Set(), now: NOW })
    expect(r.queue.map((q) => `${q.entry_revision_id}:${q.skill}`)).toEqual(['b:reading', 'a:writing', 'c:reading'])
  })
  it('nothing due and nothing new: reviews ahead of schedule, soonest due first, after due and new', () => {
    const far = '2026-12-20T00:00:00Z'
    const states = [...all3('a', '2026-11-20T00:00:00Z', far), ...all3('b', '2026-11-18T00:00:00Z', far)]
    expect(buildQueue({ entries: [entry('a'), entry('b')], states, audioVerified: new Set(), now: NOW }).queue).toEqual([
      { entry_revision_id: 'b', skill: 'reading', kind: 'ahead' }, { entry_revision_id: 'a', skill: 'reading', kind: 'ahead' },
    ])
    const mixed = buildQueue({ entries: ['a', 'b', 'c', 'd'].map((i) => entry(i)), states: [...states, ...all3('c', null, null), ...all3('d', '2026-11-14T09:59:00Z', far)], audioVerified: new Set(), now: NOW })
    expect(mixed.queue.map((q) => q.kind)).toEqual(['due', 'new', 'ahead', 'ahead'])
  })
  it('reading and writing modes ask only their skill, even for new words', () => {
    const input = { entries: ['a', 'b'].map((i) => entry(i)), states: [...all3('a', '2026-11-13T00:00:00Z', '2026-11-13T00:00:00Z'), ...all3('b', null, null)], audioVerified: new Set<string>(), now: NOW }
    const ask = (skill: 'reading' | 'writing') => buildQueue({ ...input, skills: [skill] })
    expect(ask('reading').queue.map((q) => `${q.entry_revision_id}:${q.skill}`)).toEqual(['a:reading', 'b:reading'])
    expect(ask('writing').queue.map((q) => `${q.entry_revision_id}:${q.skill}`)).toEqual(['a:writing', 'b:writing'])
    expect(ask('writing').counts.due).toEqual({ reading: 1, writing: 1, listening: 0 })
  })
  it('applies the session limit', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `e${String(i).padStart(2, '0')}`)
    const r = buildQueue({ entries: ids.map((i) => entry(i)), states: ids.flatMap((i) => all3(i, '2026-11-01T00:00:00Z', null)), audioVerified: new Set(), now: NOW, max: 20 })
    expect(r.queue).toHaveLength(20)
  })
  it('is deterministic', () => {
    const input = { entries: [entry('a'), entry('b')], states: [...all3('a', '2026-11-13T00:00:00Z', null), ...all3('b', '2026-11-13T00:00:00Z', null)], audioVerified: new Set<string>(), now: NOW }
    expect(buildQueue(input)).toEqual(buildQueue(input))
  })
})

describe('allowedGrades (FR-RATE-01, FR-WRITE-01/02)', () => {
  it('solution seen before answering → Again only', () => {
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: true, writing: { allPresent: true, shapeOk: true, noHint: true } })).toEqual(['again'])
    expect(allowedGrades({ skill: 'reading', solutionRevealedEarly: true, recallCorrect: true })).toEqual(['again'])
  })
  it('writing: a missing criterion → Again only (never Hard)', () => {
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: false, writing: { allPresent: true, shapeOk: false, noHint: true } })).toEqual(['again'])
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: false, writing: { allPresent: true, shapeOk: true, noHint: true } })).toEqual(['again', 'hard', 'good', 'easy'])
  })
  it('incorrect reading → Again only', () => {
    expect(allowedGrades({ skill: 'reading', solutionRevealedEarly: false, recallCorrect: false })).toEqual(['again'])
  })
})

describe('localDateOf', () => {
  it('freezes the local date for the time zone', () => {
    const d = new Date('2026-11-14T23:30:00Z')
    const r = localDateOf(d)
    expect(r.local_date).toBe(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10))
  })
})
