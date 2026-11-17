import { describe, expect, it } from 'vitest'
import { CINNABAR_SEED, contrastRatio, generateScheme, type Role } from '../scheme'

const PAIRS: Array<[Role, Role]> = [
  ['onPrimary', 'primary'], ['onPrimaryContainer', 'primaryContainer'], ['onSecondaryContainer', 'secondaryContainer'],
  ['onTertiaryContainer', 'tertiaryContainer'], ['onErrorContainer', 'errorContainer'], ['onError', 'error'],
  ['onSurface', 'surface'], ['onSurfaceVariant', 'surface'], ['onSurface', 'surfaceContainerHighest'],
  ['onSurfaceVariant', 'surfaceContainerHighest'], ['primary', 'surface'], ['inverseOnSurface', 'inverseSurface'],
]
// Varied seeds simulating Material You wallpapers (including hard cases: yellow, cyan, gray).
const SEEDS = [CINNABAR_SEED, '#6750A4', '#E8C547', '#00BCD4', '#7A7A7A', '#2E7D32', '#FF4081']

describe('M3 scheme (Material Color Utilities, TonalSpot, spec 2025)', () => {
  for (const seed of SEEDS) for (const dark of [false, true]) {
    it(`${seed} ${dark ? 'dark' : 'light'}: text >= 4.5:1 on its surfaces`, () => {
      const s = generateScheme(seed, dark)
      for (const [fg, bg] of PAIRS) expect(contrastRatio(s[fg], s[bg]), `${fg}/${bg} = ${s[fg]} sur ${s[bg]}`).toBeGreaterThanOrEqual(4.5)
    })
    it(`${seed} ${dark ? 'dark' : 'light'}: outline >= 3:1 (target boundary)`, () => {
      const s = generateScheme(seed, dark)
      expect(contrastRatio(s.outline, s.surface)).toBeGreaterThanOrEqual(3)
    })
  }
  it('orders tonal surfaces (light: lowest is lightest)', () => {
    const s = generateScheme(CINNABAR_SEED, false)
    const l = (h: string) => contrastRatio(h, '#000000')
    expect(l(s.surfaceContainerLowest)).toBeGreaterThan(l(s.surfaceContainer))
    expect(l(s.surfaceContainer)).toBeGreaterThan(l(s.surfaceContainerHighest))
  })
  it('is deterministic', () => expect(generateScheme(CINNABAR_SEED, true)).toEqual(generateScheme(CINNABAR_SEED, true)))
})
