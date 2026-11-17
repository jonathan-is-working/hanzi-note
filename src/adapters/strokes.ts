/**
 * StrokeTrainer port: local stroke data (hanzi-writer-data, Arphic PL),
 * served from public/strokes by the WebView — never over the network.
 */
import type { CharDataLoaderFn, CharacterJson } from 'hanzi-writer'
import dataManifest from '../assets/data-manifest.json'

export const STROKE_DATA_MANIFEST = dataManifest.strokes

let index: Set<string> | null = null
let loading: Promise<Set<string>> | null = null

/** Loads the list of covered characters (once). */
export function loadStrokeIndex(): Promise<Set<string>> {
  loading ??= fetch('/strokes/index.json').then((r) => r.json() as Promise<string>).then((s) => (index = new Set(s)))
  return loading
}

/** Synchronous after loadStrokeIndex(); false until the index is loaded. */
export function hasStrokeData(ch: string): boolean {
  return index?.has(ch) ?? false
}

const cache = new Map<string, Promise<CharacterJson>>()
export const loadCharData: CharDataLoaderFn = (ch, onLoad, onError) => {
  void loadStrokeIndex().then((idx) => {
    if (!idx.has(ch)) { onError(new Error(`Tracé indisponible : ${ch}`)); return }
    if (!cache.has(ch)) cache.set(ch, fetch(`/strokes/${encodeURIComponent(ch)}.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<CharacterJson> }))
    cache.get(ch)!.then(onLoad, (e) => { cache.delete(ch); onError(e) })
  })
}
