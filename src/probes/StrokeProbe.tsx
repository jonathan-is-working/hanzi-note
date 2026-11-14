import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { hasStrokeData, loadCharData, loadStrokeIndex } from '../adapters/strokes'
import { log } from './log'

/** SP-A : démonstration + entraînement guidé. Aucune note SRS ici (FR-STROKE-03/04). */
const CHARS = [...'学生一十口人永我谢', '\u{2A6D6}'] // caractère de l'extension B absent de hanzi-writer-data (AT-05)
const SIZE = 280
const PADDING = 10

export function StrokeProbe() {
  const host = useRef<HTMLDivElement>(null)
  const writer = useRef<HanziWriter | null>(null)
  const [ch, setCh] = useState('学')
  const [leniency, setLeniency] = useState(1.0)
  const [mode, setMode] = useState<'idle' | 'animate' | 'quiz'>('idle')
  const [tally, setTally] = useState({ correct: 0, mistakes: 0, complete: 0 })
  const [status, setStatus] = useState('')

  useEffect(() => {
    const el = host.current
    if (!el || mode === 'idle') return
    el.innerHTML = ''
    writer.current = null
    let cancelled = false
    void loadStrokeIndex().then(() => { if (!cancelled) start(el) })
    return () => { cancelled = true; el.innerHTML = '' }
  }, [ch, leniency, mode])

  function start(el: HTMLDivElement) {
    if (!hasStrokeData(ch)) {
      setStatus('Tracé indisponible — animation et entraînement guidé désactivés')
      log('SP-A', 'PASS', `ressource absente pour ${ch} → état explicite, aucun quiz créé`)
      return
    }
    const w = HanziWriter.create(el, ch, {
      width: SIZE, height: SIZE, padding: PADDING,
      charDataLoader: loadCharData,
      showCharacter: mode === 'animate',
      showOutline: mode === 'animate',
      strokeAnimationSpeed: 1,
      delayBetweenStrokes: 300,
      onLoadCharDataError: (e: unknown) => { setStatus(`Erreur de chargement : ${String(e)}`); log('SP-A', 'FAIL', `chargement ${ch}`, String(e)) },
    })
    writer.current = w
    const r = el.getBoundingClientRect()
    log('SP-A', 'INFO', 'géométrie', { ch, left: r.left, top: r.top, size: SIZE, padding: PADDING, dpr: window.devicePixelRatio })
    if (mode === 'animate') {
      setStatus('Démonstration (aucune note)')
      void w.loopCharacterAnimation()
    } else {
      setStatus('Entraînement guidé — un trait refusé ne fait pas avancer. Ce n’est pas une validation de mémoire.')
      setTally({ correct: 0, mistakes: 0, complete: 0 })
      void w.quiz({
        leniency,
        acceptBackwardsStrokes: false,
        showHintAfterMisses: false,
        highlightOnComplete: false,
        markStrokeCorrectAfterMisses: false,
        onCorrectStroke: (d) => { setTally((t) => ({ ...t, correct: t.correct + 1 })); log('SP-A', 'INFO', 'onCorrectStroke', { ch, leniency, strokeNum: d.strokeNum, mistakesOnStroke: d.mistakesOnStroke, strokesRemaining: d.strokesRemaining }) },
        onMistake: (d) => { setTally((t) => ({ ...t, mistakes: t.mistakes + 1 })); log('SP-A', 'INFO', 'onMistake', { ch, leniency, strokeNum: d.strokeNum, mistakesOnStroke: d.mistakesOnStroke }) },
        onComplete: (d) => { setTally((t) => ({ ...t, complete: t.complete + 1 })); log('SP-A', 'INFO', 'onComplete', { ch, leniency, totalMistakes: d.totalMistakes }) },
      })
    }
  }

  return (
    <section>
      <h2>P1 · Tracé (Hanzi Writer, hors ligne)</h2>
      <div className="row">
        {CHARS.map((c) => <button key={c} className={c === ch ? 'on' : ''} onClick={() => setCh(c)}>{c}</button>)}
      </div>
      <div className="row">
        leniency : {[1.5, 1.0, 0.7, 0.5].map((l) => <button key={l} className={l === leniency ? 'on' : ''} onClick={() => setLeniency(l)}>{l}</button>)}
      </div>
      <div className="row">
        <button onClick={() => setMode('animate')}>Animer</button>
        <button onClick={() => setMode('quiz')}>Entraînement guidé</button>
      </div>
      <p className="status" data-testid="stroke-status">{status}</p>
      <div ref={host} className="writer" style={{ width: SIZE, height: SIZE }} />
      {mode === 'quiz' && <p>traits acceptés {tally.correct} · refus {tally.mistakes} · terminé {tally.complete}</p>}
    </section>
  )
}
