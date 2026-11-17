/**
 * Single application clock. Regular build: system time.
 * e2e build only (VITE_E2E=1): adjustable offset to simulate days
 * (the Play Store emulator image does not allow `adb root` to change the date).
 */
let offsetMs = 0
export const now = () => new Date(Date.now() + offsetMs)
export function setClockOffsetForE2E(ms: number) {
  if (import.meta.env.VITE_E2E !== '1') throw new Error('horloge e2e indisponible')
  offsetMs = ms
}
