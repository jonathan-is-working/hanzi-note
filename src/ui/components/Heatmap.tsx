import type { HeatCell } from '../../domain/activity'

/** 12 semaines × 7 jours (FR-ACT-01). L'activité ≠ maîtrise. */
export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
  return (
    <div className="heatmap" role="img" aria-label="Activité des 12 dernières semaines">
      {weeks.map((w, i) => (
        <div key={i} className="hm-col">
          {w.map((c) => <span key={c.date} className={`hm l${c.level} ${c.future ? 'future' : ''}`} title={`${c.date} : ${c.count}`} />)}
        </div>
      ))}
    </div>
  )
}
