/**
 * Horloge applicative unique. En build normale : heure système.
 * En build e2e (VITE_E2E=1) seulement : décalage réglable pour simuler des jours
 * (l'image Play Store de l'émulateur n'autorise pas `adb root` pour changer la date).
 */
let offsetMs = 0
export const now = () => new Date(Date.now() + offsetMs)
export function setClockOffsetForE2E(ms: number) {
  if (import.meta.env.VITE_E2E !== '1') throw new Error('horloge e2e indisponible')
  offsetMs = ms
}
