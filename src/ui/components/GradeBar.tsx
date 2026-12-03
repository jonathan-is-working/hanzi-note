import { useState } from 'react'
import { GRADE_LABELS, type Grade } from '../../domain/reviewPolicy'
import { t } from '../../i18n'

/**
 * Grading: STANDARD button group (one-off actions, not toggles — a connected
 * group would be semantically wrong). Only allowed grades are enabled;
 * Easy requires explicit confirmation (FR-RATE-01).
 */

export function GradeBar({ allowed, busy, onGrade }: { allowed: Grade[]; busy: boolean; onGrade: (g: Grade) => void }) {
  const [confirmEasy, setConfirmEasy] = useState(false)
  const all: Grade[] = ['again', 'hard', 'good', 'easy']
  return (
    <div className="stack">
      <div className="grades" role="group" aria-label={t('grade.group')}>
        {all.map((g) => (
          <button key={g} className={`btn grade ${g} ${g === 'easy' && confirmEasy ? 'confirm' : ''}`} disabled={busy || !allowed.includes(g)}
            onClick={() => { if (g === 'easy' && !confirmEasy) { setConfirmEasy(true); return } onGrade(g) }}>
            <span className="label-l emph">{GRADE_LABELS[g]}</span>
          </button>
        ))}
      </div>
      {confirmEasy && <p className="body-m c-primary" role="status" style={{ margin: 0 }}>{t('grade.confirmEasy')}</p>}
    </div>
  )
}
