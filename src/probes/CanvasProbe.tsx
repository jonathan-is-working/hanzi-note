import { useRef, useState, type PointerEvent } from 'react'
import * as R from '../domain/strokeRecorder'
import { log } from './log'

/** P2 : rappel libre (FR-WRITE-01/03/04). Aucun hanzi affiché avant verrouillage. */
const TARGET = { simplified: '学生', pinyin: 'xuéshēng', meaning: 'étudiant' }
const ZONE = 150

export function CanvasProbe() {
  const [state, setState] = useState(R.emptyRecorder)
  const [zoneOf, setZoneOf] = useState<number[]>([])
  const [, setTick] = useState(0)
  const svg = useRef<SVGSVGElement>(null)
  const cancels = useRef(0)

  const pt = (e: PointerEvent): R.Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ZONE * 2, y: ((e.clientY - r.top) / r.height) * ZONE, t: e.timeStamp }
  }
  const down = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setState((s) => R.pointerDown(s, e.pointerId, pt(e)))
  }
  const move = (e: PointerEvent<SVGSVGElement>) => setState((s) => R.pointerMove(s, e.pointerId, pt(e)))
  const up = (e: PointerEvent<SVGSVGElement>) => {
    const first = state.active?.pointerId === e.pointerId ? state.active.stroke.points[0] : undefined
    if (first) setZoneOf((z) => [...z, first.x < ZONE ? 0 : 1])
    setState((s) => R.pointerUp(s, e.pointerId))
  }
  const cancel = (e: PointerEvent<SVGSVGElement>) => {
    cancels.current++
    log('P2', 'INFO', 'pointercancel reçu', { pointerId: e.pointerId })
    setState((s) => R.pointerCancel(s, e.pointerId))
  }
  const finish = () => {
    const locked = R.lock(state)
    setState(locked)
    log('P2', 'INFO', 'réponse figée', { strokes: locked.strokes.length, cancelled: locked.strokes.filter((s) => s.cancelled).length, points: locked.strokes.reduce((n, s) => n + s.points.length, 0), pointercancel: cancels.current })
  }
  const reset = () => { setState(R.emptyRecorder()); setZoneOf([]) }

  const all = state.active ? [...state.strokes, state.active.stroke] : state.strokes
  return (
    <section>
      <h2>P2 · Rappel libre (canvas)</h2>
      <p className="prompt">Écrivez de mémoire : <b>{TARGET.pinyin}</b> — « {TARGET.meaning} »</p>
      <svg
        ref={svg} className={`canvas ${state.locked ? 'locked' : ''}`} viewBox={`0 0 ${ZONE * 2} ${ZONE}`}
        style={{ touchAction: 'none' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      >
        <line x1={ZONE} y1={0} x2={ZONE} y2={ZONE} className="divider" />
        {all.map((s, i) => <path key={i} d={R.toPath(s.points)} className={s.cancelled ? 'stroke cancelled' : 'stroke'} />)}
      </svg>
      <div className="row">
        <button disabled={state.locked} onClick={() => setState(R.undo)}>Annuler trait</button>
        <button disabled={state.locked} onClick={() => setState(R.clear)}>Effacer</button>
        <button onClick={() => setTick((t) => t + 1)}>Forcer rerender</button>
        <button disabled={state.locked || state.strokes.length === 0} onClick={finish}>J’ai terminé</button>
        <button onClick={reset}>Nouvel essai</button>
      </div>
      <p>traits : {state.strokes.length} (zone 1 : {zoneOf.filter((z) => z === 0).length}, zone 2 : {zoneOf.filter((z) => z === 1).length})</p>
      {state.locked && (
        <div className="reveal">
          <span className="answer">{TARGET.simplified}</span>
          <p>Rappel manuscrit autoévalué ; ordre des traits non vérifié.</p>
        </div>
      )}
    </section>
  )
}
