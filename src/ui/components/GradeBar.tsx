import { useState } from 'react'
import { GRADE_LABELS, type Grade } from '../../domain/reviewPolicy'

/** Notes autorisées seulement ; Easy demande une confirmation expresse (FR-RATE-01). */
export function GradeBar({ allowed, busy, onGrade }: { allowed: Grade[]; busy: boolean; onGrade: (g: Grade) => void }) {
  const [confirmEasy, setConfirmEasy] = useState(false)
  const all: Grade[] = ['again', 'hard', 'good', 'easy']
  return (
    <div className="gradebar">
      <div className="grades">
        {all.map((g) => (
          <button key={g} className={`grade ${g}`} disabled={busy || !allowed.includes(g)}
            onClick={() => { if (g === 'easy' && !confirmEasy) { setConfirmEasy(true); return } onGrade(g) }}>
            <b>{GRADE_LABELS[g].label}</b><small>{GRADE_LABELS[g].help}</small>
          </button>
        ))}
      </div>
      {confirmEasy && <p className="warn">Réponse immédiate et sûre ? Touchez « Easy » une seconde fois pour confirmer.</p>}
      {allowed.length === 1 && <p className="muted small">Seul « Again » est possible : réponse incorrecte, incomplète ou solution vue avant de répondre.</p>}
    </div>
  )
}
