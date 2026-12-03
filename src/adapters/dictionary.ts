/** Dictionary port: local CFDICT (fr) + CC-CEDICT (en) shards served by the WebView. */
import { lang, type Lang } from '../i18n'
import { mergeRows, type DictRow, type Proposal } from '../domain/lexicon'
import { normalizeUserPinyin, searchKey, toMarked, toneKey } from '../domain/pinyin'
import dataManifest from '../assets/data-manifest.json'

export const DICTIONARY_MANIFEST = dataManifest.dictionaries
const SHARDS = 64
type Shard = Record<string, Array<[string, string, string, string]>>
const cache = new Map<string, Promise<Shard>>()

function shard(source: 'cfdict' | 'cedict', n: number): Promise<Shard> {
  const key = `${source}/${String(n).padStart(2, '0')}`
  if (!cache.has(key)) {
    const p = fetch(`/dict/${key}.json`).then((r) => { if (!r.ok) throw new Error(`dictionnaire ${key} : HTTP ${r.status}`); return r.json() as Promise<Shard> })
    p.catch(() => cache.delete(key))
    cache.set(key, p)
  }
  return cache.get(key)!
}

export async function lookup(word: string): Promise<DictRow[]> {
  const w = word.normalize('NFC').trim()
  if (!w) return []
  const n = w.codePointAt(0)! % SHARDS
  const out: DictRow[] = []
  for (const source of ['cfdict', 'cedict'] as const) {
    const release = DICTIONARY_MANIFEST[source].source_release
    for (const [traditional, pinyin, gloss, id] of (await shard(source, n))[w] ?? []) {
      out.push({ source_id: source, source_release: release, source_entry_id: id, simplified: w, traditional, pinyin_numbered: pinyin, gloss })
    }
  }
  return out
}

// ---------------------------------------------------------------- reverse lookup (JSON import)

type Index = Record<string, Array<[string, string]>>
const idxCache = new Map<string, Promise<Index>>()
function indexShard(kind: 'by-pinyin' | 'by-fr' | 'by-en', key: string): Promise<Index> {
  const b = /^[a-z]/.test(key) ? key[0]! : '_'
  const k = `${kind}/${b}`
  if (!idxCache.has(k)) {
    const p = fetch(`/dict/${k}.json`).then((r) => (r.ok ? (r.json() as Promise<Index>) : {}))
    p.catch(() => idxCache.delete(k)); idxCache.set(k, p)
  }
  return idxCache.get(k)!
}

/** Meaning key (French or English gloses): must match scripts/build-data.mjs (frKey). */
export const meaningKey = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[«»"!?.]/g, '').replace(/\s+/g, ' ').trim()

async function proposalsFor(cands: Array<[string, string]>, keep: (p: Proposal) => boolean, limit: number): Promise<Proposal[]> {
  const out: Proposal[] = []
  for (const simp of new Set(cands.map((c) => c[0]))) {
    const wanted = new Set(cands.filter((c) => c[0] === simp).map((c) => toneKey(c[1])))
    for (const p of mergeRows(await lookup(simp))) if (wanted.has(toneKey(p.pinyin_numbered)) && keep(p)) out.push(p)
    if (out.length >= limit) break
  }
  return out
}

/** Pinyin only (with or without tones) → (characters, pinyin, meaning). Given tones filter strictly. */
export async function lookupByPinyin(pinyin: string, limit = 12): Promise<Proposal[]> {
  const key = searchKey(pinyin)
  if (!key) return []
  const cands = (await indexShard('by-pinyin', key))[key] ?? []
  const hasTones = /[1-4]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(pinyin)
  const tk = toneKey(normalizeUserPinyin(pinyin))
  // Tone marks typed without spaces ("lǎoshī") cannot be split into syllables: compare marked forms instead.
  const marked = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\s'·-]/g, '')
  const filtered = hasTones ? cands.filter((c) => toneKey(c[1]) === tk || marked(toMarked(c[1])) === marked(pinyin)) : cands
  return proposalsFor(filtered.length ? filtered : cands, () => true, limit)
}

const ARTICLES: Record<Lang, RegExp> = { fr: /^(le |la |les |l'|un |une |des |se |s'|etre |faire )/, en: /^(to |a |an |the )/ }

/** Translation only → candidates in one language; no exact sense match, no proposal. */
async function lookupByMeaning(text: string, language: Lang, limit: number): Promise<Proposal[]> {
  const k = meaningKey(text)
  for (const v of [k, k.replace(ARTICLES[language], '')]) {
    const cands = (await indexShard(`by-${language}`, v))[v]
    if (cands?.length) return proposalsFor(cands, (p) => !!(language === 'fr' ? p.meaning_fr : p.meaning_en), limit)
  }
  return []
}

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
  const sense = (own ?? '').split(/\s*;\s*/).find((s) => meaningKey(s).replace(/^(to |a |an |the |le |la |les |l'|un |une )/, '') === k.replace(/^(to |a |an |the |le |la |les |l'|un |une )/, ''))
  return translationRank(own, text) * 10 + (sense && RARE.test(sense) ? 4 : sense && /\(/.test(sense) ? 1 : 0) + (other ? 0 : 2)
}

/** Translation only: tries the interface language first, then the other one. */
export async function lookupByTranslation(text: string, limit = 12): Promise<{ proposals: Proposal[]; language: Lang }> {
  const order: Lang[] = lang() === 'fr' ? ['fr', 'en'] : ['en', 'fr']
  for (const language of order) {
    const all = await lookupByMeaning(text, language, 40)
    const score = (p: Proposal) => proposalScore(p, language, text)
    if (all.length) return { proposals: [...all].sort((x, y) => score(x) - score(y)).slice(0, limit), language }
  }
  return { proposals: [], language: order[0]! }
}
