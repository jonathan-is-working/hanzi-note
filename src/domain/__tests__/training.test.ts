import { describe, expect, it } from 'vitest'
import { answerDrill, drillScore, MASTERY, startDrill } from '../training'
import { parseWordsJson } from '../importJson'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`)
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }

describe('theme drill', () => {
  it('ends only once every word is known twice in a row, whatever the misses', () => {
    for (const n of [1, 2, 5, 100]) {
      const rng = seeded(n); let d = startDrill(ids(n), {}, rng); let guard = 0
      while (d.queue.length && guard++ < 5000) d = answerDrill(d, rng() < 0.6, rng)
      expect(d.queue).toEqual([])
      expect(drillScore(d)).toMatchObject({ mastered: n, total: n, points: n * MASTERY })
    }
  })
  it('never shows the same word twice in a row nor queues it twice', () => {
    const rng = seeded(3); let d = startDrill(ids(6), {}, rng)
    while (d.queue.length) {
      const id = d.queue[0]
      d = answerDrill(d, rng() < 0.7, rng)
      expect(d.queue[0]).not.toBe(id)
      expect(new Set(d.queue).size).toBe(d.queue.length)
    }
  })
  it('a miss resets the word and returns after 4 others; a success waits at least 8', () => {
    const d = startDrill(ids(30)); const id = d.queue[0]!
    const known = answerDrill(d, true); expect(known.queue.indexOf(id)).toBeGreaterThanOrEqual(8); expect(known.streaks[id]).toBe(1)
    const missed = answerDrill({ ...d, streaks: { ...d.streaks, [id]: 1 } }, false)
    expect(missed.queue.indexOf(id)).toBe(4); expect(missed.streaks[id]).toBe(0)
  })
  it('spaces the last word with mastered ones', () => {
    const d = answerDrill({ queue: ['w0'], streaks: { w0: 0, w1: 2, w2: 2, w3: 2, w4: 2 } }, false)
    expect(d.queue.indexOf('w0')).toBe(4)
  })
  it('resumes without the words already mastered', () => expect(startDrill(ids(3), { w1: 2 }).queue.sort()).toEqual(['w0', 'w2']))
})

describe('hanzinote-words JSON import', () => {
  it('accepts a word with a single field and keeps the theme', () => {
    const r = parseWordsJson(JSON.stringify({ format: 'hanzinote-words', version: 1, theme: 'Famille', words: [{ hanzi: '学生' }, { pinyin: 'lǎoshī' }, { translation: 'Chine' }, { hanzi: '谢谢', pinyin: 'xiè xie', translation: 'merci' }] }))
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.list.theme).toBe('Famille'); expect(r.list.words).toHaveLength(4); expect(r.list.words[1]).toEqual({ hanzi: null, pinyin: 'lǎoshī', translation: null }) }
  })
  it('accepts a plain list and strings', () => {
    const r = parseWordsJson('["学生", {"translation": "banque"}]')
    expect(r.ok && r.list.words.map((x) => x.hanzi)).toEqual(['学生', null])
  })
  it('rejects an empty word, invalid JSON and a wrong format', () => {
    const r = parseWordsJson('{"words":[{},{"hanzi":"学"}]}'); expect(r.ok && r.warnings.length).toBe(1)
    expect(parseWordsJson('{"words":').ok).toBe(false)
    expect(parseWordsJson('{"format":"autre","words":[]}').ok).toBe(false)
    expect(parseWordsJson('{"words":[{}]}').ok).toBe(false)
  })
})
