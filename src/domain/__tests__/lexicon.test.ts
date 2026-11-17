import { describe, expect, it } from 'vitest'
import { duplicateKey, matches, mergeRows, parseImport, sourceFor, suggest, type DictRow } from '../lexicon'

const row = (source_id: DictRow['source_id'], simplified: string, pinyin: string, gloss: string, traditional = simplified): DictRow =>
  ({ source_id, source_release: 'x', source_entry_id: `${source_id}:${simplified}:${pinyin}`, simplified, traditional, pinyin_numbered: pinyin, gloss })

const DICT: Record<string, DictRow[]> = {
  行: [row('cfdict', '行', 'hang2', 'rangée'), row('cfdict', '行', 'xing2', 'marcher'), row('cedict', '行', 'xing2', 'to walk'), row('cedict', '行', 'heng2', 'conduct')],
  银行: [row('cfdict', '银行', 'yin2 hang2', 'banque', '銀行'), row('cedict', '银行', 'yin2 hang2', 'bank', '銀行')],
  银: [row('cfdict', '银', 'yin2', 'argent', '銀')],
  学生: [row('cfdict', '学生', 'xue2 sheng5', 'étudiant', '學生')],
  学: [row('cfdict', '学', 'xue2', 'étudier', '學')], 生: [row('cfdict', '生', 'sheng1', 'naître')],
}
const lookup = async (w: string) => DICT[w] ?? []

describe('lexicon', () => {
  it('AT-03: proposes distinct readings of 行 separately, merging FR with EN', () => {
    const p = mergeRows(DICT['行']!)
    expect(p.map((x) => x.pinyin_numbered)).toEqual(['hang2', 'xing2', 'heng2'])
    expect(p.find((x) => x.pinyin_numbered === 'xing2')).toMatchObject({ meaning_fr: 'marcher', meaning_en: 'to walk' })
  })
  it('lists the whole word first; per-character help is separate and labeled', async () => {
    const s = await suggest('银行', lookup)
    expect(s.word).toHaveLength(1)
    expect(s.word[0]).toMatchObject({ pinyin_numbered: 'yin2 hang2', meaning_fr: 'banque', traditional: '銀行' })
    expect(s.perCharacter.map((c) => c.character)).toEqual(['银', '行'])
  })
  it('unknown word: no word proposal, never a concatenated meaning', async () => {
    const s = await suggest('学行', lookup)
    expect(s.word).toEqual([])
    expect(s.perCharacter).toHaveLength(2)
  })
  it('detects user edits in provenance', () => {
    const p = mergeRows(DICT['学生']!)[0]!
    expect(sourceFor(p, { pinyin: 'xue2 sheng5', meaning_fr: 'étudiant', meaning_en: null, traditional: '學生' }).confidence).toBe('dictionary')
    const edited = sourceFor(p, { pinyin: 'xue2 sheng1', meaning_fr: 'élève', meaning_en: null, traditional: '學生' })
    expect(edited.confidence).toBe('user'); expect(edited.edited_fields).toEqual(['pinyin', 'meaning_fr'])
    expect(sourceFor(null, { pinyin: 'a1', meaning_fr: null, meaning_en: null, traditional: null }).confidence).toBe('user')
  })
  it('AT-02 import: drops blank lines, keeps order, never splits words', () => {
    const l = parseImport('学生\n\n  老师  \n中国 | zhong1 guo2 | Chine\nhello\n')
    expect(l.map((x) => x.simplified)).toEqual(['学生', '老师', '中国', 'hello'])
    expect(l[2]).toMatchObject({ pinyinInput: 'zhong1 guo2', meaningInput: 'Chine' })
    expect(l[3]!.error).toBeTruthy()
    expect(l[0]!.lineNo).toBe(1); expect(l[2]!.lineNo).toBe(4)
  })
  it('duplicate = form + reading + meaning; homophones and homographs are not duplicates', () => {
    const a = { simplified: '行', pinyin_canonical: 'xing2', meaning_fr: 'marcher', meaning_en: null }
    expect(duplicateKey(a)).toBe(duplicateKey({ ...a, meaning_fr: ' Marcher ' }))
    expect(duplicateKey(a)).not.toBe(duplicateKey({ ...a, pinyin_canonical: 'hang2' }))
    expect(duplicateKey({ simplified: '是', pinyin_canonical: 'shi4', meaning_fr: 'être', meaning_en: null })).not.toBe(duplicateKey({ simplified: '事', pinyin_canonical: 'shi4', meaning_fr: 'affaire', meaning_en: null }))
  })
  it('searches by hanzi, toneless pinyin and accent-insensitive meaning', () => {
    const e = { simplified: '学生', traditional: '學生', pinyin_canonical: 'xue2 sheng5', meaning_fr: 'étudiant', meaning_en: null }
    for (const q of ['学', '學生', 'xuesheng', 'xué', 'etudiant', 'ÉTUD']) expect(matches(e, q)).toBe(true)
    expect(matches(e, 'banque')).toBe(false)
  })
})
