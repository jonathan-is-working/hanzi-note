/**
 * Free-hand stroke recorder (FR-WRITE-01/04), React-independent:
 * state lives in a plain object, the UI only renders it. No analysis,
 * no feedback: keeps the path and finger lifts.
 */
export interface Point { x: number; y: number; t: number }
export interface Stroke { points: Point[]; cancelled: boolean }

export interface PointerMeta {
  pointerType?: string
  /** True when palm rejection is currently active (stylus hover/grace window or manual stylus-only toggle). */
  rejectTouch?: boolean
}

export interface RecorderState {
  strokes: Stroke[]
  active: { pointerId: number; pointerType?: string; stroke: Stroke } | null
  locked: boolean
}

export const emptyRecorder = (): RecorderState => ({ strokes: [], active: null, locked: false })

/** True when a touch contact should be rejected as palm (only while stylus protection is active). */
export function isPalmTouch(meta?: PointerMeta): boolean {
  return meta?.pointerType === 'touch' && !!meta.rejectTouch
}

export function pointerDown(s: RecorderState, pointerId: number, p: Point, meta?: PointerMeta): RecorderState {
  if (s.locked || isPalmTouch(meta)) return s
  if (s.active) {
    // If a stylus touches down while a finger/palm touch is active, discard the palm stroke and let the stylus draw.
    if (meta?.pointerType === 'pen' && s.active.pointerType === 'touch') {
      return { ...s, active: { pointerId, pointerType: 'pen', stroke: { points: [p], cancelled: false } } }
    }
    return s // one pointer at a time; ignore the second
  }
  return { ...s, active: { pointerId, pointerType: meta?.pointerType, stroke: { points: [p], cancelled: false } } }
}

/** Discards an in-progress touch stroke (e.g. palm rested just before the stylus hovered). */
export function discardActiveTouch(s: RecorderState): RecorderState {
  if (s.locked || s.active?.pointerType !== 'touch') return s
  return { ...s, active: null }
}

export function pointerMove(s: RecorderState, pointerId: number, p: Point): RecorderState {
  if (s.locked || !s.active || s.active.pointerId !== pointerId) return s
  return { ...s, active: { ...s.active, stroke: { ...s.active.stroke, points: [...s.active.stroke.points, p] } } }
}

/** pointerup: the stroke is kept. */
export function pointerUp(s: RecorderState, pointerId: number): RecorderState {
  if (!s.active || s.active.pointerId !== pointerId) return s
  return { ...s, strokes: [...s.strokes, s.active.stroke], active: null }
}

/**
 * pointercancel (system gesture, incoming call…): keep what was drawn
 * but flag it, so ink is never silently lost.
 */
export function pointerCancel(s: RecorderState, pointerId: number): RecorderState {
  if (!s.active || s.active.pointerId !== pointerId) return s
  return { ...s, strokes: [...s.strokes, { ...s.active.stroke, cancelled: true }], active: null }
}

export function undo(s: RecorderState): RecorderState {
  if (s.locked) return s
  return { ...s, strokes: s.strokes.slice(0, -1) }
}

export function clear(s: RecorderState): RecorderState {
  return s.locked ? s : emptyRecorder()
}

/** "Done": freezes the answer; irreversible for this attempt. */
export function lock(s: RecorderState): RecorderState {
  const strokes = s.active ? [...s.strokes, s.active.stroke] : s.strokes
  return { strokes, active: null, locked: true }
}

export function toPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}
