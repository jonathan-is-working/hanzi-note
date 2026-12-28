/**
 * Free training: never touches the SRS schedule.
 * One drill: every word of a theme comes back until it is mastered.
 */
export type Face = 'hanzi' | 'pinyin' | 'sens' | 'audio'

export interface TrainingWord { id: string; simplified: string; pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null; theme?: string | null; traditional?: string | null; notes?: string | null }

/** Correct answers in a row, with other words in between, needed to master a word. */
export const MASTERY = 2
/** Other words shown before a missed / known word returns (as far as the theme allows). */
const MISS_GAP = 4
const KNOWN_GAP = 8

/** `queue[0]` is the current card; `streaks` holds the correct answers in a row per word. */
export interface Drill { queue: string[]; streaks: Record<string, number> }

const isMastered = (streaks: Record<string, number>, id: string) => (streaks[id] ?? 0) >= MASTERY

function shuffle<T>(items: T[], rng: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!] }
  return a
}

/** Shuffled start; words already mastered in `saved` (resumed drill) are not asked again. */
export function startDrill(ids: string[], saved: Record<string, number> = {}, rng: () => number = Math.random): Drill {
  const streaks = Object.fromEntries(ids.map((id) => [id, saved[id] ?? 0]))
  return { queue: shuffle(ids.filter((id) => !isMastered(streaks, id)), rng), streaks }
}

/**
 * A miss resets the word and brings it back soon; a success sends it far away.
 * When few words are left, mastered ones fill the gap: the same card never
 * returns at once, so the answer has to be recalled rather than echoed.
 */
export function answerDrill(d: Drill, correct: boolean, rng: () => number = Math.random): Drill {
  const [id, ...rest] = d.queue
  if (id === undefined) return d
  const streaks = { ...d.streaks, [id]: correct ? Math.min(MASTERY, (d.streaks[id] ?? 0) + 1) : 0 }
  if (Object.keys(streaks).every((x) => isMastered(streaks, x))) return { queue: [], streaks }
  if (isMastered(streaks, id)) return { queue: rest, streaks }
  const gap = correct ? KNOWN_GAP : MISS_GAP
  if (rest.length < gap) {
    const spare = Object.keys(streaks).filter((x) => x !== id && isMastered(streaks, x) && !rest.includes(x))
    rest.push(...shuffle(spare, rng).slice(0, gap - rest.length))
  }
  // Known: anywhere in the far half, so the order cannot be learned.
  const from = Math.min(rest.length, correct ? Math.max(gap, Math.ceil(rest.length / 2)) : gap)
  const at = correct ? from + Math.floor(rng() * (rest.length - from + 1)) : from
  return { queue: [...rest.slice(0, at), id, ...rest.slice(at)], streaks }
}

export function drillScore(d: Drill): { mastered: number; total: number; points: number; maxPoints: number } {
  const v = Object.values(d.streaks)
  return { mastered: v.filter((n) => n >= MASTERY).length, total: v.length, points: v.reduce((s, n) => s + n, 0), maxPoints: v.length * MASTERY }
}
