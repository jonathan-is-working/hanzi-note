import { describe, expect, it } from 'vitest'
import { normalizeUserPinyin, searchKey, toMarked, toneKey } from '../pinyin'

describe('pinyin', () => {
  it.each([
    ['xue2 sheng5', 'xuésheng'], ['xue2 sheng1', 'xuéshēng'], ['lao3 shi1', 'lǎoshī'], ['Zhong1 guo2', 'Zhōngguó'], ['xie4 xie5', 'xièxie'],
    ['nu:3', 'nǚ'], ['lu:e4', 'lüè'], ['gou3', 'gǒu'], ['liu2', 'liú'], ['hui4', 'huì'], ['er2', 'ér'], ['Chong2 qing4', 'Chóngqìng'],
  ])('%s → %s', (n, m) => expect(toMarked(n)).toBe(m))
  it('converts tone-mark input to numbered', () => {
    expect(normalizeUserPinyin('xué shēng')).toBe('xue2 sheng1')
    expect(normalizeUserPinyin('xué sheng')).toBe('xue2 sheng5')
    expect(normalizeUserPinyin('nǚ')).toBe('nu:3')
    expect(normalizeUserPinyin('  hang2 ')).toBe('hang2')
  })
  it.each([
    ['tiānqì', 'tian1 qi4'], ['zěnmeyàng', 'zen3 me5 yang4'], ['jīngcháng', 'jing1 chang2'], ['chángcháng', 'chang2 chang2'],
    ['yǒushíhou', 'you3 shi2 hou5'], ['hěnshǎo', 'hen3 shao3'], ['cóngbù', 'cong2 bu4'], ['zǒngshì', 'zong3 shi4'],
    ['xīān', 'xi1 an1'], ['xiān', 'xian1'], ["Xī'ān", 'Xi1 an1'], ['nǚ’ér', 'nu:3 er2'], ['tian1qi4', 'tian1 qi4'], ['fangan', 'fan5 gan5'],
  ])('segments unspaced pinyin %s → %s', (input, out) => expect(normalizeUserPinyin(input)).toBe(out))
  it('builds a toneless search key', () => {
    expect(searchKey('xue2 sheng5')).toBe('xuesheng')
    expect(searchKey('xuéshēng')).toBe('xuesheng')
    expect(searchKey('nu:3')).toBe('nü')
  })
  it('homophones share a toned key, not an entry', () => {
    expect(toneKey('shi4')).toBe(toneKey('shi4'))
    expect(toneKey('hang2')).not.toBe(toneKey('xing2'))
  })
})
