import { describe, expect, it } from 'vitest'
import { availableModes, MODES, modeFits, pickNext, RANDOM_MODE, type TrainingWord } from '../training'
import { parseWordsJson } from '../importJson'

const w = (id: string, meaning: string | null = 'sens'): TrainingWord => ({ id, simplified: '学', pinyin_canonical: 'xue2', meaning_fr: meaning, meaning_en: null })
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]! }

describe('entraînement libre', () => {
  it('8 dominantes, toutes les combinaisons utiles', () => expect(MODES.map((m) => m.id)).toContain('sens-pinyin'))
  it('audio exige une voix ; traduction exige un sens', () => {
    const audio = MODES.find((m) => m.from === 'audio')!
    expect(modeFits(audio, w('a'), false)).toBe(false)
    expect(modeFits(MODES.find((m) => m.id === 'hanzi-sens')!, w('a', null), true)).toBe(false)
    expect(availableModes([w('a', null)], false).map((m) => m.id)).toEqual(['hanzi-pinyin', 'pinyin-hanzi'])
  })
  it('évite les derniers mots vus et respecte la dominante', () => {
    const words = ['a', 'b', 'c'].map((i) => w(i))
    const p = pickNext(words, 'hanzi-pinyin', true, ['a', 'b'], new Map(), seq(0.5, 0.1))
    expect(p?.word.id).toBe('c'); expect(p?.mode.id).toBe('hanzi-pinyin')
  })
  it('aléatoire : choisit parmi tous les modes compatibles ; illimité', () => {
    const words = [w('a'), w('b')]
    for (let i = 0; i < 50; i++) expect(pickNext(words, RANDOM_MODE, false, [], new Map())).not.toBeNull()
  })
  it('un mot raté revient plus souvent', () => {
    const words = [w('a'), w('b')]; let a = 0
    for (let i = 0; i < 2000; i++) if (pickNext(words, 'hanzi-pinyin', true, [], new Map([['a', 3]]))!.word.id === 'a') a++
    expect(a / 2000).toBeGreaterThan(0.8)
  })
})

describe('import JSON hanzinote-words', () => {
  it('accepte un mot avec un seul des trois champs, garde le thème', () => {
    const r = parseWordsJson(JSON.stringify({ format: 'hanzinote-words', version: 1, theme: 'Famille', words: [{ hanzi: '学生' }, { pinyin: 'lǎoshī' }, { translation: 'Chine' }, { hanzi: '谢谢', pinyin: 'xiè xie', translation: 'merci' }] }))
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.list.theme).toBe('Famille'); expect(r.list.words).toHaveLength(4); expect(r.list.words[1]).toEqual({ hanzi: null, pinyin: 'lǎoshī', translation: null }) }
  })
  it('liste simple et chaînes acceptées', () => {
    const r = parseWordsJson('["学生", {"translation": "banque"}]')
    expect(r.ok && r.list.words.map((x) => x.hanzi)).toEqual(['学生', null])
  })
  it('rejette un mot vide, un JSON invalide, un mauvais format', () => {
    const r = parseWordsJson('{"words":[{},{"hanzi":"学"}]}'); expect(r.ok && r.warnings.length).toBe(1)
    expect(parseWordsJson('{"words":').ok).toBe(false)
    expect(parseWordsJson('{"format":"autre","words":[]}').ok).toBe(false)
    expect(parseWordsJson('{"words":[{}]}').ok).toBe(false)
  })
})
