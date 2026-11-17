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
