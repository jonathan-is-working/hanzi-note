import { GRADE_LABELS, type Grade } from '../../domain/reviewPolicy'
import { t } from '../../i18n'

const ALL_GRADES: Grade[] = ['again', 'hard', 'good', 'easy']

/** Direct 4-button FSRS grading bar (Again / Hard / Good / Easy). */
export function GradeBar({ allowed = ALL_GRADES, busy, onGrade }: { allowed?: Grade[]; busy: boolean; onGrade: (g: Grade) => void }) {
  return (
    <div className="grades" role="group" aria-label={t('grade.group')}>
      {ALL_GRADES.map((g) => (
        <button key={g} className={`btn grade ${g}`} disabled={busy || !allowed.includes(g)} onClick={() => onGrade(g)}>
          <span className="label-l emph">{GRADE_LABELS[g]}</span>
        </button>
      ))}
    </div>
  )
}
