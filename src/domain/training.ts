/**
 * Free training: never touches the SRS schedule.
 * One run = every word of a theme once, shuffled, then it stops. Goal: a full run without a miss.
 */
export type Face = 'hanzi' | 'pinyin' | 'sens' | 'audio'

export interface TrainingWord { id: string; simplified: string; pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null; theme?: string | null; traditional?: string | null; notes?: string | null }

/** `queue[0]` is the current card; `full` = the run covers the whole theme (not only the missed words). */
export interface Drill { queue: string[]; missed: string[]; total: number; full: boolean }

export function startDrill(ids: string[], full = true, rng: () => number = Math.random): Drill {
  const queue = [...ids]
  for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [queue[i], queue[j]] = [queue[j]!, queue[i]!] }
  return { queue, missed: [], total: ids.length, full }
}

/** Each word is asked once per run: a miss is recorded, never asked again before the end. */
export function answerDrill(d: Drill, correct: boolean): Drill {
  const [id, ...queue] = d.queue
  if (id === undefined) return d
  return { ...d, queue, missed: correct ? d.missed : [...d.missed, id] }
}

/** Resumes a saved run, or null when it is over or its words changed since. */
export function resumeDrill(saved: Drill, ids: string[]): Drill | null {
  const known = new Set(ids)
  const usable = Array.isArray(saved.queue) && saved.queue.length > 0 && (!saved.full || saved.total === ids.length) && [...saved.queue, ...saved.missed].every((id) => known.has(id))
  return usable ? saved : null
}
