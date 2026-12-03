/** Pure translation ranking helpers (no runtime/manifest dependencies). */
import type { Proposal } from '../domain/lexicon'
import type { Lang } from '../i18n'

/** Meaning key (French or English gloses): must match scripts/build-data.mjs (frKey). */
export const meaningKey = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[«»"!?.]/g, '').replace(/\s+/g, ' ').trim()

/**
 * Rank for a searched translation: an exact sense beats a partial match, and an earlier
 * sense (the word's primary meaning) beats a later one.
 */
export function translationRank(meaning: string | null, text: string): number {
  const k = meaningKey(text)
  const senses = (meaning ?? '').split(/\s*;\s*/).map(meaningKey)
  const exact = senses.findIndex((s) => s === k || s.replace(/^(to |a |an |the |le |la |les |l'|un |une )/, '') === k)
  if (exact >= 0) return exact
  return senses.some((s) => s.includes(k)) ? 100 : 1000
}

const RARE = /\((literary|archaic|old|dialect|classical|Cantonese|Taiwan|obsolete|onom\.)[^)]*\)|\b(variant of|surname)\b/i

/** Score of a candidate for a searched translation (lower is better); ties favor common, non-literary words. */
export function proposalScore(p: Pick<Proposal, 'meaning_fr' | 'meaning_en'>, language: Lang, text: string): number {
  const [own, other] = language === 'fr' ? [p.meaning_fr, p.meaning_en] : [p.meaning_en, p.meaning_fr]
  const k = meaningKey(text)
  const sense = (own ?? '').split(/\s*;\s*/).find(
    (s) => meaningKey(s).replace(/^(to |a |an |the |le |la |les |l'|un |une )/, '') === k.replace(/^(to |a |an |the |le |la |les |l'|un |une )/, ''),
  )
  return translationRank(own, text) * 10 + (sense && RARE.test(sense) ? 4 : sense && /\(/.test(sense) ? 1 : 0) + (other ? 0 : 2)
}
