import { useRef, type CSSProperties, type Dispatch, type PointerEvent, type SetStateAction } from 'react'
import * as R from '../../domain/strokeRecorder'
import { t } from '../../i18n'
import { Icon } from '../m3/Icon'
import { notifyPenDown, notifyPenHover, useStylusOnly } from '../palmRejection'

/**
 * Free-hand canvas (FR-WRITE-01/03/04): one box per character, no model,
 * no shadow, no feedback. touch-action:none, palm rejection for tablet styluses,
 * pointercancel handled, state owned by the parent (survives rerenders).
 */
const CELL = 100
export function WritingCanvas({ zones, state, setState }: { zones: number; state: R.RecorderState; setState: Dispatch<SetStateAction<R.RecorderState>> }) {
  const svg = useRef<SVGSVGElement>(null)
  const [stylusOnly] = useStylusOnly()
  const width = CELL * zones
  const pt = (e: PointerEvent): R.Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * CELL, t: e.timeStamp }
  }
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') notifyPenDown()
    const meta: R.PointerMeta = { pointerType: e.pointerType, width: e.width, height: e.height, stylusOnly }
    if (R.isPalmTouch(meta)) return
    e.preventDefault()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* synthetic events */ }
    const p = pt(e)
    setState((s) => R.pointerDown(s, e.pointerId, p, meta))
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen' && e.buttons === 0) { notifyPenHover(); return }
    if (state.active?.pointerId !== e.pointerId) return
    const p = pt(e)
    setState((s) => R.pointerMove(s, e.pointerId, p))
  }
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (state.active?.pointerId !== e.pointerId) return
    setState((s) => R.pointerUp(s, e.pointerId))
  }
  const onCancel = (e: PointerEvent<SVGSVGElement>) => {
    if (state.active?.pointerId !== e.pointerId) return
    setState((s) => R.pointerCancel(s, e.pointerId))
  }
  const strokes = state.active ? [...state.strokes, state.active.stroke] : state.strokes
  const style = { '--zones': zones, aspectRatio: `${zones} / 1`, touchAction: 'none' } as CSSProperties
  return (
    <svg
      ref={svg} className={`canvas ${state.locked ? 'locked' : ''}`} viewBox={`0 0 ${width} ${CELL}`} style={style}
      aria-label={t('canvas.label', { n: zones })}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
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

/** Compact palm-rejection toggle button placed outside the SVG canvas. */
export function StylusToggle() {
  const [stylusOnly, setStylusOnly] = useStylusOnly()
  return (
    <button
      type="button"
      className={`btn s ${stylusOnly ? 'tonal' : 'outlined'}`}
      aria-pressed={stylusOnly}
      title={t('canvas.stylusHint')}
      onClick={() => setStylusOnly(!stylusOnly)}
    >
      <Icon name="stylus_note" />
      {t('canvas.stylusOnly')}
    </button>
  )
}
