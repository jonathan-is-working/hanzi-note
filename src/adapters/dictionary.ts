/** Port Dictionary : fragments locaux CFDICT (fr) + CC-CEDICT (en), servis par la WebView. */
import { mergeRows, type DictRow, type Proposal } from '../domain/lexicon'
import { normalizeUserPinyin, searchKey, toneKey } from '../domain/pinyin'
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

// ---------------------------------------------------------------- recherche inverse (import JSON)

type Index = Record<string, Array<[string, string]>>
const idxCache = new Map<string, Promise<Index>>()
function indexShard(kind: 'by-pinyin' | 'by-fr', key: string): Promise<Index> {
  const b = /^[a-z]/.test(key) ? key[0]! : '_'
  const k = `${kind}/${b}`
  if (!idxCache.has(k)) {
    const p = fetch(`/dict/${k}.json`).then((r) => (r.ok ? (r.json() as Promise<Index>) : {}))
    p.catch(() => idxCache.delete(k)); idxCache.set(k, p)
  }
  return idxCache.get(k)!
}

/** Clé française : identique à scripts/build-data.mjs (frKey). */
export const frKey = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[«»"!?.]/g, '').replace(/\s+/g, ' ').trim()

async function proposalsFor(cands: Array<[string, string]>, keep: (p: Proposal) => boolean, limit: number): Promise<Proposal[]> {
  const out: Proposal[] = []
  for (const simp of new Set(cands.map((c) => c[0]))) {
    const wanted = new Set(cands.filter((c) => c[0] === simp).map((c) => toneKey(c[1])))
    for (const p of mergeRows(await lookup(simp))) if (wanted.has(toneKey(p.pinyin_numbered)) && keep(p)) out.push(p)
    if (out.length >= limit) break
  }
  return out
}

/** Pinyin seul (avec ou sans tons) → couples (caractère, pinyin, sens). Tons fournis = filtre strict. */
export async function lookupByPinyin(pinyin: string, limit = 12): Promise<Proposal[]> {
  const key = searchKey(pinyin)
  if (!key) return []
  const cands = (await indexShard('by-pinyin', key))[key] ?? []
  const hasTones = /[1-4]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(pinyin)
  const tk = toneKey(normalizeUserPinyin(pinyin))
  const filtered = hasTones ? cands.filter((c) => toneKey(c[1]) === tk) : cands
  return proposalsFor(filtered.length ? filtered : cands, () => true, limit)
}

/** Traduction française seule → couples ; sans variante exacte, aucune proposition. */
export async function lookupByFrench(text: string, limit = 12): Promise<Proposal[]> {
  const k = frKey(text)
  const variants = [k, k.replace(/^(le |la |les |l'|un |une |des |se |s'|etre |faire )/, '')]
  for (const v of variants) {
    const cands = (await indexShard('by-fr', v))[v]
    if (cands?.length) return proposalsFor(cands, (p) => !!p.meaning_fr, limit)
  }
  return []
}
