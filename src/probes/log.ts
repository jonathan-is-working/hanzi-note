/** Journal M0 : affiché à l'écran et envoyé à logcat (tag Capacitor/Console) avec préfixe M0|. */
export type Verdict = 'PASS' | 'FAIL' | 'INFO' | 'MANUAL'
export interface LogLine { at: string; probe: string; verdict: Verdict; message: string; data?: unknown }

const lines: LogLine[] = []
const listeners = new Set<() => void>()

export function log(probe: string, verdict: Verdict, message: string, data?: unknown) {
  const line = { at: new Date().toISOString(), probe, verdict, message, data }
  lines.push(line)
  console.log(`M0|${probe}|${verdict}|${message}${data === undefined ? '' : '|' + JSON.stringify(data)}`)
  listeners.forEach((l) => l())
}
export const getLines = () => lines
export function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }

// Accès du banc d'essai adb/DevTools (build debug M0 uniquement).
;(window as unknown as { __m0: unknown }).__m0 = { getLines }
