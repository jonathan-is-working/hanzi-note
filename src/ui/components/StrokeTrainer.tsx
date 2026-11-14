import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { Icon } from '../m3/Icon'
import { hasStrokeData, loadCharData, loadStrokeIndex } from '../../adapters/strokes'

/**
 * Démonstration (FR-STROKE-03) et entraînement guidé (FR-STROKE-04).
 * N'émet AUCUNE note SRS ; onPracticeComplete sert au diagnostic (guided_strokes).
 * Paramètres issus de SP-A (voir docs/m0) ; leniency par défaut 1.0.
 */
export const GUIDED_LENIENCY = 1.0
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || undefined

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
    const size = Math.min(280, window.innerWidth - 80)
    const w = HanziWriter.create(el, ch, {
      width: size, height: size, padding: 12, charDataLoader: loadCharData,
      strokeColor: css('--md-sys-color-on-surface'), outlineColor: css('--md-sys-color-outline-variant'), drawingColor: css('--md-sys-color-primary'), highlightColor: css('--md-sys-color-tertiary'), radicalColor: null,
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

  if (!chars.length) return <p className="body-m on-variant">Aucun caractère chinois.</p>
  return (
    <div className="trainer">
      {chars.length > 1 && (
        <div className="cbg" role="group" aria-label="Caractère">
          {chars.map((c, i) => <button key={i} aria-pressed={c === ch} onClick={() => setCh(c)}><span className="hz" lang="zh-CN" translate="no">{c}</span></button>)}
        </div>
      )}
      <div className="cbg" role="group" aria-label="Mode">
        <button aria-pressed={mode === 'animate'} onClick={() => { setMode('animate'); setRun((r) => r + 1) }}><Icon name="play_arrow" size={18} />Animation</button>
        <button aria-pressed={mode === 'quiz'} onClick={() => { setMode('quiz'); setRun((r) => r + 1) }}><Icon name="gesture" size={18} />Guidé</button>
      </div>
      <div ref={host} className="writer" />
      <p className="body-s on-variant" role="status" style={{ margin: 0, textAlign: 'center' }}>{status}</p>
    </div>
  )
}
