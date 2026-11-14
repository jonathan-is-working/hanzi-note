/** Port StrokeTrainer : données de traits locales (sous-ensemble Arphic, cf. manifest.json). */
import type { CharDataLoaderFn, CharacterJson } from 'hanzi-writer'
import manifest from '../assets/strokes/manifest.json'

const modules = import.meta.glob<{ default: CharacterJson }>(['../assets/strokes/*.json', '!../assets/strokes/manifest.json'])

export const STROKE_DATA_MANIFEST = manifest as { source: string; version: string; files: Record<string, string> }

export function hasStrokeData(ch: string): boolean {
  return ch in STROKE_DATA_MANIFEST.files
}

/** charDataLoader compatible Hanzi Writer ; jamais de réseau. */
export const loadCharData: CharDataLoaderFn = (ch, onLoad, onError) => {
  const loader = modules[`../assets/strokes/${ch}.json`]
  if (!hasStrokeData(ch) || !loader) { onError(new Error(`Tracé indisponible : ${ch}`)); return }
  loader().then((m) => onLoad(m.default), onError)
}
