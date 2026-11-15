/** Indicateurs du tableau de bord (tirés de l'état du scheduler, jamais du simple volume d'activité). */
export type Stage = 'new' | 'learning' | 'known' | 'mastered'
export const STAGES: Array<{ id: Stage; label: string }> = [
  { id: 'new', label: 'Nouveaux' }, { id: 'learning', label: 'En apprentissage' }, { id: 'known', label: 'Acquis' }, { id: 'mastered', label: 'Maîtrisés' },
]
export interface CardLite { scheduleStatus: string; stability: number }

/** Stade d'un mot = celui de sa compétence la moins avancée parmi celles introduites. */
export function stageOf(cards: Array<CardLite | null>): Stage {
  const intro = cards.filter((c): c is CardLite => c !== null)
  if (!intro.length) return 'new'
  if (intro.some((c) => c.scheduleStatus !== 'review')) return 'learning'
  const s = Math.min(...intro.map((c) => c.stability))
  return s >= 21 ? 'mastered' : s >= 7 ? 'known' : 'learning'
}

export function lastDays(today: string, n: number): string[] {
  const d = new Date(`${today}T00:00:00Z`)
  return Array.from({ length: n }, (_, i) => { const x = new Date(d); x.setUTCDate(d.getUTCDate() - (n - 1 - i)); return x.toISOString().slice(0, 10) })
}
