/**
 * Enregistreur de traits libres (FR-WRITE-01/04), indépendant de React :
 * l'état vit dans un objet, l'UI ne fait que l'afficher. Aucune analyse,
 * aucun feedback : on conserve la trajectoire et les levées de doigt.
 */
export interface Point { x: number; y: number; t: number }
export interface Stroke { points: Point[]; cancelled: boolean }

export interface RecorderState {
  strokes: Stroke[]
  active: { pointerId: number; stroke: Stroke } | null
  locked: boolean
}

export const emptyRecorder = (): RecorderState => ({ strokes: [], active: null, locked: false })

export function pointerDown(s: RecorderState, pointerId: number, p: Point): RecorderState {
  if (s.locked || s.active) return s // un seul doigt à la fois ; on ignore le 2e
  return { ...s, active: { pointerId, stroke: { points: [p], cancelled: false } } }
}

export function pointerMove(s: RecorderState, pointerId: number, p: Point): RecorderState {
  if (s.locked || !s.active || s.active.pointerId !== pointerId) return s
  return { ...s, active: { pointerId, stroke: { ...s.active.stroke, points: [...s.active.stroke.points, p] } } }
}

/** pointerup : le trait est conservé. */
export function pointerUp(s: RecorderState, pointerId: number): RecorderState {
  if (!s.active || s.active.pointerId !== pointerId) return s
  return { ...s, strokes: [...s.strokes, s.active.stroke], active: null }
}

/**
 * pointercancel (geste système, appel entrant…) : on conserve ce qui a été
 * tracé mais on le marque, pour ne pas perdre silencieusement de l'encre.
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

/** « J'ai terminé » : fige la réponse ; irréversible pour cette tentative. */
export function lock(s: RecorderState): RecorderState {
  const strokes = s.active ? [...s.strokes, s.active.stroke] : s.strokes
  return { strokes, active: null, locked: true }
}

export function toPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}
