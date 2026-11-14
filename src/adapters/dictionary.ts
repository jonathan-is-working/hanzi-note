/** Port Dictionary : fragments locaux CFDICT (fr) + CC-CEDICT (en), servis par la WebView. */
import type { DictRow } from '../domain/lexicon'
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
