/**
 * Heatmap 12 semaines (FR-ACT-01). Seuls les review_event (épreuves évaluées,
 * Again compris) comptent ; au plus une contribution par (entrée, compétence, date locale).
 * Semaines du lundi au dimanche, la dernière colonne contient aujourd'hui.
 */
export interface ActivityEvent { entry_revision_id: string; skill: string; local_date: string }
export interface HeatCell { date: string; count: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }

export function level(count: number): HeatCell['level'] {
  if (count <= 0) return 0
  if (count <= 4) return 1
  if (count <= 9) return 2
  if (count <= 19) return 3
  return 4
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 12 colonnes × 7 lignes (lundi→dimanche), ordre colonne par colonne. */
export function heatmap(events: ActivityEvent[], today: string, weeks = 12): HeatCell[] {
  const perDay = new Map<string, Set<string>>()
  for (const e of events) (perDay.get(e.local_date) ?? perDay.set(e.local_date, new Set()).get(e.local_date)!).add(`${e.entry_revision_id}|${e.skill}`)
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7 // 0 = lundi
  const start = addDays(today, -dow - (weeks - 1) * 7)
  const cells: HeatCell[] = []
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i)
    const count = perDay.get(date)?.size ?? 0
    cells.push({ date, count, level: level(count), future: date > today })
  }
  return cells
}
