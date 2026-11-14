import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { hasStrokeData, loadCharData, loadStrokeIndex } from '../../adapters/strokes'

/**
 * Démonstration (FR-STROKE-03) et entraînement guidé (FR-STROKE-04).
 * N'émet AUCUNE note SRS ; onPracticeComplete sert au diagnostic (guided_strokes).
 * Paramètres issus de SP-A (voir docs/m0) ; leniency par défaut 1.0.
 */
export const GUIDED_LENIENCY = 1.0

export function StrokeTrainer({ text, onPracticeComplete }: { text: string; onPracticeComplete?: (ch: string, mistakes: number) => void }) {
  const chars = [...text].filter((c) => /\p{Script=Han}/u.test(c))
  const [ch, setCh] = useState(chars[0] ?? '')
  const [mode, setMode] = useState<'animate' | 'quiz'>('animate')
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [run, setRun] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const onDone = useRef(onPracticeComplete)
  onDone.current = onPracticeComplete

  useEffect(() => { void loadStrokeIndex().then(() => setReady(true)) }, [])

  useEffect(() => {
    const el = host.current
    if (!el || !ready || !ch) return
    el.innerHTML = ''
    if (!hasStrokeData(ch)) { setStatus('Tracé indisponible pour ce caractère : ni animation ni entraînement guidé.'); return }
    const size = Math.min(260, window.innerWidth - 64)
    const w = HanziWriter.create(el, ch, {
      width: size, height: size, padding: 8, charDataLoader: loadCharData,
      showCharacter: mode === 'animate', showOutline: mode === 'animate',
      strokeAnimationSpeed: 1, delayBetweenStrokes: 250, drawingWidth: 28,
    })
    if (mode === 'animate') {
      setStatus('Démonstration : ordre et direction des traits. Aucune note.')
      void w.animateCharacter()
    } else {
      setStatus('Entraînement guidé : un trait refusé ne fait pas avancer. Ce n’est pas une preuve de mémoire.')
      void w.quiz({
        leniency: GUIDED_LENIENCY, acceptBackwardsStrokes: false, showHintAfterMisses: false,
        highlightOnComplete: false, markStrokeCorrectAfterMisses: false,
        onComplete: (d) => { setStatus(`Terminé — ${d.totalMistakes} refus. (Entraînement, sans effet sur la révision.)`); onDone.current?.(ch, d.totalMistakes) },
      })
    }
    return () => { el.innerHTML = '' }
  }, [ch, mode, ready, run])

  if (!chars.length) return <p className="muted">Aucun caractère chinois.</p>
  return (
    <div className="trainer">
      {chars.length > 1 && <div className="row">{chars.map((c, i) => <button key={i} className={c === ch ? 'on' : ''} onClick={() => setCh(c)}>{c}</button>)}</div>}
      <div className="row">
        <button className={mode === 'animate' ? 'on' : ''} onClick={() => { setMode('animate'); setRun((r) => r + 1) }}>▶ Animation</button>
        <button className={mode === 'quiz' ? 'on' : ''} onClick={() => { setMode('quiz'); setRun((r) => r + 1) }}>✍ Entraînement guidé</button>
      </div>
      <div ref={host} className="writer" />
      <p className="muted small">{status}</p>
    </div>
  )
}
