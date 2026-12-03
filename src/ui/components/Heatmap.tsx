import type { HeatCell } from '../../domain/activity'
import { t } from '../../i18n'

/** 12 weeks × 7 days (FR-ACT-01). Text legend; activity is not mastery. */
export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const active = cells.filter((c) => c.count > 0).length
  return (
    <div>
      <div className="heatmap" role="img" aria-label={t('heatmap.label', { n: active })}>
        {cells.map((c) => <span key={c.date} className={`hm l${c.level} ${c.future ? 'future' : ''}`} title={`${c.date} : ${c.count}`} />)}
      </div>
      <div className="hm-legend body-s on-variant" aria-hidden="true">
        <span>{t('heatmap.less')}</span>{[0, 1, 2, 3, 4].map((l) => <span key={l} className={`hm l${l}`} />)}<span>{t('heatmap.more')}</span>
      </div>
    </div>
  )
}
