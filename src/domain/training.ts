/**
 * Entraînement libre : autant que l'on veut, sans toucher au calendrier SRS.
 * Une « dominante » = une face montrée → une face à retrouver ; « aléatoire » les mélange.
 */
export type Face = 'hanzi' | 'pinyin' | 'sens' | 'audio'
export interface TrainingMode { id: string; from: Face; to: Face; label: string }

const FACE_FR: Record<Face, string> = { hanzi: 'Caractère', pinyin: 'Pinyin', sens: 'Traduction', audio: 'Audio' }
const PAIRS: Array<[Face, Face]> = [
  ['hanzi', 'pinyin'], ['hanzi', 'sens'], ['pinyin', 'hanzi'], ['sens', 'hanzi'],
  ['pinyin', 'sens'], ['sens', 'pinyin'], ['audio', 'hanzi'], ['audio', 'sens'],
]
export const MODES: TrainingMode[] = PAIRS.map(([from, to]) => ({ id: `${from}-${to}`, from, to, label: `${FACE_FR[from]} → ${FACE_FR[to]}` }))
export const RANDOM_MODE = 'random'

export interface TrainingWord { id: string; simplified: string; pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null; theme?: string | null }

/** Un mode est jouable pour ce mot si les deux faces existent (audio = voix chinoise disponible). */
export function modeFits(m: TrainingMode, w: TrainingWord, voice: boolean): boolean {
  const has = (f: Face) => f === 'hanzi' ? true : f === 'pinyin' ? !!w.pinyin_canonical.trim() : f === 'sens' ? !!(w.meaning_fr?.trim() || w.meaning_en?.trim()) : voice
  return has(m.from) && has(m.to)
}

export function availableModes(words: TrainingWord[], voice: boolean): TrainingMode[] {
  return MODES.filter((m) => words.some((w) => modeFits(m, w, voice)))
}

export interface Pick { word: TrainingWord; mode: TrainingMode }

/**
 * Tirage pondéré : un mot raté revient plus souvent ; les derniers mots vus sont évités.
 * `rng` injecté pour des tests déterministes.
 */
export function pickNext(words: TrainingWord[], modeId: string, voice: boolean, recent: string[], misses: ReadonlyMap<string, number>, rng: () => number = Math.random): Pick | null {
  const modes = modeId === RANDOM_MODE ? MODES : MODES.filter((m) => m.id === modeId)
  const avoid = new Set(recent.slice(-Math.min(5, Math.max(0, words.length - 1))))
  const options: Array<{ pick: Pick; weight: number }> = []
  for (const w of words) {
    if (avoid.has(w.id)) continue
    const fitting = modes.filter((m) => modeFits(m, w, voice))
    if (!fitting.length) continue
    const mode = fitting[Math.floor(rng() * fitting.length)]!
    options.push({ pick: { word: w, mode }, weight: 1 + 2 * (misses.get(w.id) ?? 0) })
  }
  if (!options.length) return null
  let r = rng() * options.reduce((s, o) => s + o.weight, 0)
  for (const o of options) { r -= o.weight; if (r <= 0) return o.pick }
  return options.at(-1)!.pick
}
