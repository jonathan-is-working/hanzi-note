import { describe, expect, it } from 'vitest'
import { proposalScore, translationRank } from '../dictionaryRanking'

describe('translationRank', () => {
  it('prefers the word whose primary sense is the searched translation', () => {
    expect(translationRank('bank ; CL:家[jia1]', 'bank')).toBe(0)
    expect(translationRank('raised ground ; bank', 'bank')).toBe(1)
    expect(translationRank('banking ; finance', 'bank')).toBe(100)
    expect(translationRank('river', 'bank')).toBe(1000)
  })

  it('ignores articles, accents and case', () => {
    expect(translationRank('to eat ; meal', 'Eat')).toBe(0)
    expect(translationRank('banque ; la Banque', 'banque')).toBe(0)
    expect(translationRank('grand frère', 'GRAND FRERE')).toBe(0)
  })
})

describe('proposalScore', () => {
  it('breaks ties in favor of common, non-literary words', () => {
    const yinhang = { meaning_en: 'bank ; CL:家[jia1]', meaning_fr: 'banque' }
    const rare = { meaning_en: 'bank ; shore', meaning_fr: null }
    const chi = { meaning_en: 'to eat ; to consume', meaning_fr: 'manger' }
    const literary = { meaning_en: '(literary) to eat', meaning_fr: null }
    expect(proposalScore(yinhang, 'en', 'bank')).toBeLessThan(proposalScore(rare, 'en', 'bank'))
    expect(proposalScore(chi, 'en', 'to eat')).toBeLessThan(proposalScore(literary, 'en', 'to eat'))
  })
})
