import { useRef, type Dispatch, type PointerEvent, type SetStateAction } from 'react'
import * as R from '../../domain/strokeRecorder'
import { t } from '../../i18n'

/**
 * Free-hand canvas (FR-WRITE-01/03/04): one box per character, no model,
 * no shadow, no feedback. touch-action:none, pointercancel handled,
 * state owned by the parent (survives rerenders).
 */
const CELL = 100
export function WritingCanvas({ zones, state, setState }: { zones: number; state: R.RecorderState; setState: Dispatch<SetStateAction<R.RecorderState>> }) {
  const svg = useRef<SVGSVGElement>(null)
  const width = CELL * zones
  const pt = (e: PointerEvent): R.Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * CELL, t: e.timeStamp }
  }
  const strokes = state.active ? [...state.strokes, state.active.stroke] : state.strokes
  return (
    <svg
      ref={svg} className={`canvas ${state.locked ? 'locked' : ''}`} viewBox={`0 0 ${width} ${CELL}`} style={{ aspectRatio: `${zones} / 1`, touchAction: 'none' }}
      aria-label={t('canvas.label', { n: zones })}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setState((s) => R.pointerDown(s, e.pointerId, pt(e))) }}
      onPointerMove={(e) => setState((s) => R.pointerMove(s, e.pointerId, pt(e)))}
      onPointerUp={(e) => setState((s) => R.pointerUp(s, e.pointerId))}
      onPointerCancel={(e) => setState((s) => R.pointerCancel(s, e.pointerId))}
    >
      {Array.from({ length: zones }, (_, i) => (
        <g key={i} className="grid">
          <rect x={i * CELL + 1} y={1} width={CELL - 2} height={CELL - 2} />
          <line x1={i * CELL + CELL / 2} y1={4} x2={i * CELL + CELL / 2} y2={CELL - 4} />
          <line x1={i * CELL + 4} y1={CELL / 2} x2={i * CELL + CELL - 4} y2={CELL / 2} />
        </g>
      ))}
      {strokes.map((s, i) => <path key={i} d={R.toPath(s.points)} className={s.cancelled ? 'stroke cancelled' : 'stroke'} />)}
    </svg>
  )
}
