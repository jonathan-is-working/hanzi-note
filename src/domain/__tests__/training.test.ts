import { describe, expect, it } from 'vitest'
import { answerDrill, resumeDrill, startDrill } from '../training'
import { parseWordsJson } from '../importJson'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`)

describe('theme run', () => {
  it('asks every word exactly once, shuffled, then stops even with misses', () => {
    let d = startDrill(ids(100)); const asked: string[] = []
    expect(d.queue).not.toEqual(ids(100))
    while (d.queue.length) { asked.push(d.queue[0]!); d = answerDrill(d, asked.length % 10 !== 0) }
    expect(asked).toHaveLength(100); expect(new Set(asked).size).toBe(100)
    expect(d.missed).toEqual(asked.filter((_, i) => (i + 1) % 10 === 0))
    expect(answerDrill(d, true)).toBe(d)
  })
  it('resumes an unfinished run, not a finished one nor one whose words changed', () => {
    const d = answerDrill(startDrill(ids(3)), false)
    expect(resumeDrill(d, ids(3))).toBe(d)
    expect(resumeDrill(d, ids(4))).toBeNull()
    expect(resumeDrill({ ...d, queue: [] }, ids(3))).toBeNull()
    expect(resumeDrill({ ...d, queue: ['gone'] }, ids(3))).toBeNull()
  })
})

describe('hanzinote-words JSON import', () => {
  it('accepts a word with a single field and keeps the theme', () => {
    const r = parseWordsJson(JSON.stringify({ format: 'hanzinote-words', version: 1, theme: 'Famille', words: [{ hanzi: '学生' }, { pinyin: 'lǎoshī' }, { translation: 'Chine' }, { hanzi: '谢谢', pinyin: 'xiè xie', translation: 'merci' }] }))
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.list.theme).toBe('Famille'); expect(r.list.words).toHaveLength(4); expect(r.list.words[1]).toEqual({ hanzi: null, pinyin: 'lǎoshī', translation: null }) }
  })
  it('keeps the theme of each word so one file can hold several themes', () => {
    const r = parseWordsJson(JSON.stringify({ format: 'hanzinote-words', version: 1, theme: 'Default', words: [{ hanzi: '我', theme: ' A ' }, { hanzi: '车', theme: 'B' }, { hanzi: '雨' }] }))
    expect(r.ok && r.list.theme).toBe('Default')
    expect(r.ok && r.list.words.map((w) => w.theme)).toEqual(['A', 'B', undefined])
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
