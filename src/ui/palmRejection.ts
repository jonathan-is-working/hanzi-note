/**
 * Stylus palm rejection state for tablet drawing canvases (WritingCanvas & StrokeTrainer).
 *
 * - Automatically engages stylus-only mode when a pen pointer hovers or touches down,
 *   so resting a palm on the screen never draws stray marks.
 * - Remembers the preference in localStorage so subsequent launches on a tablet start protected.
 * - Users can manually toggle stylus-only mode off (to draw with a finger) or on (before touching).
 */
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'hanzinote_stylus_only'
const listeners = new Set<() => void>()

function readInitial(): boolean {
  try { return localStorage.getItem(STORAGE_KEY) === '1' } catch { return false }
}

let stylusOnly = readInitial()
let manualOff = false
let globalWired = false

function emit() {
  for (const fn of listeners) fn()
}

export function getStylusOnly(): boolean {
  return stylusOnly
}

export function setStylusOnly(next: boolean, manual = false): void {
  if (manual) manualOff = !next
  if (stylusOnly === next) return
  stylusOnly = next
  try { localStorage.setItem(STORAGE_KEY, next ? '1' : '0') } catch { /* ignore */ }
  emit()
}

/** Called on pen pointerdown: always enables stylus-only mode. */
export function notifyPenDown(): void {
  manualOff = false
  setStylusOnly(true)
}

/** Called on pen hover (pointerenter/pointermove): enables unless the user explicitly turned it off. */
export function notifyPenHover(): void {
  if (!manualOff) setStylusOnly(true)
}

function wireGlobalPenListener() {
  if (globalWired || typeof window === 'undefined') return
  globalWired = true
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'pen') notifyPenDown() }, { capture: true, passive: true })
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'pen') notifyPenHover() }, { capture: true, passive: true })
}

export function useStylusOnly(): [boolean, (next: boolean) => void] {
  wireGlobalPenListener()
  const active = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    getStylusOnly,
    () => false,
  )
  return [active, (next: boolean) => setStylusOnly(next, true)]
}
