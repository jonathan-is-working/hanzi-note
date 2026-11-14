import type { HeatCell } from '../../domain/activity'

/** 12 semaines × 7 jours (FR-ACT-01). Légende textuelle ; l'activité n'est pas la maîtrise. */
export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const active = cells.filter((c) => c.count > 0).length
  return (
    <div>
      <div className="heatmap" role="img" aria-label={`Activité des 12 dernières semaines : ${active} jour(s) avec au moins une épreuve`}>
        {cells.map((c) => <span key={c.date} className={`hm l${c.level} ${c.future ? 'future' : ''}`} title={`${c.date} : ${c.count}`} />)}
      </div>
      <div className="hm-legend body-s on-variant" aria-hidden="true">
        <span>Moins</span>{[0, 1, 2, 3, 4].map((l) => <span key={l} className={`hm l${l}`} />)}<span>Plus</span>
      </div>
    </div>
  )
}
