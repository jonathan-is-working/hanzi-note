import { describe, expect, it } from 'vitest'
import { CINNABAR_SEED, contrastRatio, generateScheme, type Role } from '../scheme'

const PAIRS: Array<[Role, Role]> = [
  ['onPrimary', 'primary'], ['onPrimaryContainer', 'primaryContainer'], ['onSecondaryContainer', 'secondaryContainer'],
  ['onTertiaryContainer', 'tertiaryContainer'], ['onErrorContainer', 'errorContainer'], ['onError', 'error'],
  ['onSurface', 'surface'], ['onSurfaceVariant', 'surface'], ['onSurface', 'surfaceContainerHighest'],
  ['onSurfaceVariant', 'surfaceContainerHighest'], ['primary', 'surface'], ['inverseOnSurface', 'inverseSurface'],
]
// Graines variées pour simuler des fonds d'écran Material You (dont des cas difficiles : jaune, cyan, gris).
const SEEDS = [CINNABAR_SEED, '#6750A4', '#E8C547', '#00BCD4', '#7A7A7A', '#2E7D32', '#FF4081']

describe('schéma M3 (Material Color Utilities, TonalSpot, spec 2025)', () => {
  for (const seed of SEEDS) for (const dark of [false, true]) {
    it(`${seed} ${dark ? 'sombre' : 'clair'} : texte ≥ 4,5:1 sur ses surfaces`, () => {
      const s = generateScheme(seed, dark)
      for (const [fg, bg] of PAIRS) expect(contrastRatio(s[fg], s[bg]), `${fg}/${bg} = ${s[fg]} sur ${s[bg]}`).toBeGreaterThanOrEqual(4.5)
    })
    it(`${seed} ${dark ? 'sombre' : 'clair'} : outline ≥ 3:1 (limite de cible)`, () => {
      const s = generateScheme(seed, dark)
      expect(contrastRatio(s.outline, s.surface)).toBeGreaterThanOrEqual(3)
    })
  }
  it('surfaces tonales ordonnées (clair : lowest le plus clair)', () => {
    const s = generateScheme(CINNABAR_SEED, false)
    const l = (h: string) => contrastRatio(h, '#000000')
    expect(l(s.surfaceContainerLowest)).toBeGreaterThan(l(s.surfaceContainer))
    expect(l(s.surfaceContainer)).toBeGreaterThan(l(s.surfaceContainerHighest))
  })
  it('déterministe', () => expect(generateScheme(CINNABAR_SEED, true)).toEqual(generateScheme(CINNABAR_SEED, true)))
})
