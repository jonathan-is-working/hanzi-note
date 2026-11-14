import { describe, expect, it } from 'vitest'
import { allowedGrades, buildQueue, localDateOf, type EntryView, type StateView } from '../reviewPolicy'

const NOW = new Date('2026-11-14T10:00:00.000Z')
const entry = (id: string, hasMeaning = true): EntryView => ({ id, created_at_utc: `2026-11-01T00:00:0${id.length % 10}.000Z`, hasMeaning })
const st = (id: string, skill: StateView['skill'], due: string | null, availability: StateView['availability'] = due ? 'active' : 'not_introduced'): StateView =>
  ({ entry_revision_id: id, skill, availability, due_at_utc: due, hasCard: due !== null })
const all3 = (id: string, r: string | null, w: string | null, l: string | null = null) => [st(id, 'reading', r), st(id, 'writing', w), st(id, 'listening', l)]

describe('buildQueue', () => {
  it('dues d’abord, une seule compétence par entrée, compétences entrelacées', () => {
    const { queue } = buildQueue({
      entries: [entry('a'), entry('b'), entry('c')],
      states: [...all3('a', '2026-11-13T00:00:00Z', '2026-11-12T00:00:00Z'), ...all3('b', '2026-11-10T00:00:00Z', null), ...all3('c', null, '2026-11-14T09:00:00Z')],
      audioVerified: new Set(), reviewedToday: new Set(), introducedTodayCount: 0, now: NOW,
    })
    expect(queue).toEqual([
      { entry_revision_id: 'b', skill: 'reading', kind: 'due' },
      { entry_revision_id: 'a', skill: 'writing', kind: 'due' },
      { entry_revision_id: 'c', skill: 'writing', kind: 'due' },
    ])
  })
  it('AT-09 : Listening sans audio vérifié = bloqué, jamais dû ; avec audio = dû', () => {
    const base = { entries: [entry('a')], states: all3('a', null, null, '2026-11-01T00:00:00Z').map((s) => s.skill === 'listening' ? { ...s, availability: 'active' as const } : s), reviewedToday: new Set<string>(), introducedTodayCount: 5, now: NOW }
    const blocked = buildQueue({ ...base, audioVerified: new Set() })
    expect(blocked.queue).toEqual([]); expect(blocked.counts.blockedAudio).toBe(1); expect(blocked.counts.due.listening).toBe(0)
    expect(buildQueue({ ...base, audioVerified: new Set(['a']) }).queue).toEqual([{ entry_revision_id: 'a', skill: 'listening', kind: 'due' }])
  })
  it('sans sens : blocked_content pour toutes les compétences', () => {
    const r = buildQueue({ entries: [entry('a', false)], states: all3('a', null, null), audioVerified: new Set(['a']), reviewedToday: new Set(), introducedTodayCount: 0, now: NOW })
    expect(r.queue).toEqual([]); expect(r.counts.blockedContent).toBe(3)
  })
  it('FR-SRS-04 : 5 introductions/jour max, une compétence nouvelle par entrée, Reading d’abord', () => {
    const ids = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7']
    const r = buildQueue({ entries: ids.map((i) => entry(i)), states: ids.flatMap((i) => all3(i, null, null)), audioVerified: new Set(), reviewedToday: new Set(), introducedTodayCount: 2, now: NOW })
    expect(r.queue).toHaveLength(3)
    expect(new Set(r.queue.map((q) => q.entry_revision_id)).size).toBe(3)
    expect(r.queue.every((q) => q.skill === 'reading' && q.kind === 'new')).toBe(true)
    expect(r.counts.newEligible).toBe(7)
  })
  it('FR-RATE-04 : entrée déjà évaluée aujourd’hui exclue même si de nouveau due (pas court FSRS)', () => {
    const r = buildQueue({ entries: [entry('a')], states: all3('a', '2026-11-14T09:59:00Z', '2026-11-14T09:00:00Z'), audioVerified: new Set(), reviewedToday: new Set(['a']), introducedTodayCount: 0, now: NOW })
    expect(r.queue).toEqual([]); expect(r.counts.due.reading).toBe(1)
  })
  it('limite de séance', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `e${String(i).padStart(2, '0')}`)
    const r = buildQueue({ entries: ids.map((i) => entry(i)), states: ids.flatMap((i) => all3(i, '2026-11-01T00:00:00Z', null)), audioVerified: new Set(), reviewedToday: new Set(), introducedTodayCount: 0, now: NOW, max: 20 })
    expect(r.queue).toHaveLength(20)
  })
  it('déterministe', () => {
    const input = { entries: [entry('a'), entry('b')], states: [...all3('a', '2026-11-13T00:00:00Z', null), ...all3('b', '2026-11-13T00:00:00Z', null)], audioVerified: new Set<string>(), reviewedToday: new Set<string>(), introducedTodayCount: 0, now: NOW }
    expect(buildQueue(input)).toEqual(buildQueue(input))
  })
})

describe('allowedGrades (FR-RATE-01, FR-WRITE-01/02)', () => {
  it('solution vue avant réponse → Again seulement', () => {
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: true, writing: { allPresent: true, shapeOk: true, noHint: true } })).toEqual(['again'])
    expect(allowedGrades({ skill: 'reading', solutionRevealedEarly: true, recallCorrect: true })).toEqual(['again'])
  })
  it('écriture : un critère manquant → Again seulement (jamais Hard)', () => {
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: false, writing: { allPresent: true, shapeOk: false, noHint: true } })).toEqual(['again'])
    expect(allowedGrades({ skill: 'writing', solutionRevealedEarly: false, writing: { allPresent: true, shapeOk: true, noHint: true } })).toEqual(['again', 'hard', 'good', 'easy'])
  })
  it('lecture incorrecte → Again seulement', () => {
    expect(allowedGrades({ skill: 'reading', solutionRevealedEarly: false, recallCorrect: false })).toEqual(['again'])
  })
})

describe('localDateOf', () => {
  it('date locale figée selon le fuseau', () => {
    const d = new Date('2026-11-14T23:30:00Z')
    const r = localDateOf(d)
    expect(r.local_date).toBe(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10))
  })
})
