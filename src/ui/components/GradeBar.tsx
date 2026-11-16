import { useState } from 'react'
import { GRADE_LABELS, type Grade } from '../../domain/reviewPolicy'

/**
 * Notation : groupe de boutons STANDARD (actions ponctuelles, pas des bascules — un groupe
 * connecté serait sémantiquement faux). Seules les notes autorisées sont actives ;
 * Easy demande une confirmation expresse (FR-RATE-01).
 */

export function GradeBar({ allowed, busy, onGrade }: { allowed: Grade[]; busy: boolean; onGrade: (g: Grade) => void }) {
  const [confirmEasy, setConfirmEasy] = useState(false)
  const all: Grade[] = ['again', 'hard', 'good', 'easy']
  return (
    <div className="stack">
      <div className="grades" role="group" aria-label="Noter la réponse">
        {all.map((g) => (
          <button key={g} className={`btn grade ${g} ${g === 'easy' && confirmEasy ? 'confirm' : ''}`} disabled={busy || !allowed.includes(g)}
            onClick={() => { if (g === 'easy' && !confirmEasy) { setConfirmEasy(true); return } onGrade(g) }}>
            <span className="label-l emph">{GRADE_LABELS[g].label}</span>
          </button>
        ))}
      </div>
      {confirmEasy && <p className="body-m c-primary" role="status" style={{ margin: 0 }}>Touchez « Easy » à nouveau pour confirmer.</p>}
    </div>
  )
}
