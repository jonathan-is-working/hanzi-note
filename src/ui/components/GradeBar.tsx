import { useState } from 'react'
import { GRADE_LABELS, type Grade } from '../../domain/reviewPolicy'

/**
 * Notation : groupe de boutons STANDARD (actions ponctuelles, pas des bascules — un groupe
 * connecté serait sémantiquement faux). Seules les notes autorisées sont actives ;
 * Easy demande une confirmation expresse (FR-RATE-01).
 */
const SHORT: Record<Grade, string> = { again: 'raté', hard: 'difficile', good: 'autonome', easy: 'immédiat' }

export function GradeBar({ allowed, busy, onGrade }: { allowed: Grade[]; busy: boolean; onGrade: (g: Grade) => void }) {
  const [confirmEasy, setConfirmEasy] = useState(false)
  const all: Grade[] = ['again', 'hard', 'good', 'easy']
  return (
    <div className="stack">
      <div className="grades" role="group" aria-label="Noter la réponse">
        {all.map((g) => (
          <button key={g} className={`btn grade ${g} ${g === 'easy' && confirmEasy ? 'confirm' : ''}`} disabled={busy || !allowed.includes(g)}
            aria-describedby={`grade-${g}-help`}
            onClick={() => { if (g === 'easy' && !confirmEasy) { setConfirmEasy(true); return } onGrade(g) }}>
            <span className="label-l emph">{GRADE_LABELS[g].label}</span><small id={`grade-${g}-help`}>{SHORT[g]}</small>
          </button>
        ))}
      </div>
      {confirmEasy && <p className="body-m c-primary" role="status" style={{ margin: 0 }}>Réponse immédiate et sûre ? Touchez « Easy » à nouveau pour confirmer.</p>}
      {allowed.length === 1 && <p className="body-s on-variant" style={{ margin: 0 }}>Seul « Again » est possible : réponse incorrecte, incomplète ou solution vue avant de répondre.</p>}
    </div>
  )
}
