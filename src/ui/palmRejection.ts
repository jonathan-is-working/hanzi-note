/**
 * Stylus palm rejection state for tablet drawing canvases (WritingCanvas & StrokeTrainer).
 *
 * - Touch writing works normally by default on phones and tablets (no contact-size heuristic,
 *   because Android WebView often reports large width/height for regular fingertips).
 * - Whenever a pen pointer hovers or draws, touch events on the canvas are automatically
 *   ignored for a short grace window (PEN_GRACE_MS) so a resting palm never leaves stray marks.
 * - Users can also toggle manual "Stylus only" mode for strict palm rejection during long pauses.
 */
import { useSyncExternalStore } from 'react'

export const PEN_GRACE_MS = 1500

const listeners = new Set<() => void>()
let manualStylusOnly = false
let lastPenAt = 0
let globalWired = false

function emit() {
  for (const fn of listeners) fn()
}

export function getManualStylusOnly(): boolean {
  return manualStylusOnly
}

export function setManualStylusOnly(next: boolean): void {
  if (manualStylusOnly === next) return
  manualStylusOnly = next
  emit()
}

/** Records stylus hover or contact to activate the automatic palm-rejection grace window. */
export function notifyPenActivity(now = Date.now()): void {
  lastPenAt = now
}

/** True when touch input on a drawing canvas should be ignored as palm. */
export function shouldRejectTouch(now = Date.now()): boolean {
  return manualStylusOnly || (lastPenAt > 0 && now - lastPenAt < PEN_GRACE_MS)
}

function wireGlobalPenListener() {
  if (globalWired || typeof window === 'undefined') return
  globalWired = true
  const onPen = (e: PointerEvent) => { if (e.pointerType === 'pen') notifyPenActivity() }
  window.addEventListener('pointerdown', onPen, { capture: true, passive: true })
  window.addEventListener('pointermove', onPen, { capture: true, passive: true })
  window.addEventListener('pointerup', onPen, { capture: true, passive: true })
}

export function useStylusOnly(): [boolean, (next: boolean) => void] {
  wireGlobalPenListener()
  const active = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    getManualStylusOnly,
    () => false,
  )
  return [active, setManualStylusOnly]
}
