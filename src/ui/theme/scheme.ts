/**
 * Schéma de couleurs Material 3 généré par Material Color Utilities (Google, Apache-2.0).
 * Variante TonalSpot = celle d'Android / Material You. Spec 2025 = M3 Expressive.
 * Graine : couleur du fond d'écran (Material You, Android 12+) ou cinabre HanziNote.
 *
 * Note : MCU 0.4.0 publie un import sans extension (color_spec_2025.js) que Node ESM
 * strict refuse ; Vite/Vitest le résolvent. Ne pas importer ce module hors bundler.
 */
import { Hct, MaterialDynamicColors, SchemeTonalSpot, argbFromHex, hexFromArgb } from '@material/material-color-utilities'

export const CINNABAR_SEED = '#9A4434'

/** Rôles exposés en variables CSS --md-sys-color-<kebab>. */
export const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'inversePrimary',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'surfaceDim', 'surfaceBright', 'onSurface', 'onSurfaceVariant',
  'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
  'inverseSurface', 'inverseOnSurface', 'outline', 'outlineVariant', 'scrim', 'shadow',
] as const
export type Role = (typeof ROLES)[number]
export type Scheme = Record<Role, string>

const mdc = new MaterialDynamicColors()

export function generateScheme(seedHex: string, dark: boolean, contrast = 0): Scheme {
  const s = new SchemeTonalSpot(Hct.fromInt(argbFromHex(seedHex)), dark, contrast, '2025', 'phone')
  const out = {} as Scheme
  for (const r of ROLES) out[r] = hexFromArgb((mdc[r]() as { getArgb(x: typeof s): number }).getArgb(s))
  return out
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)

/** Bloc CSS de variables pour un schéma. */
export function schemeToCss(s: Scheme): string {
  return ROLES.map((r) => `--md-sys-color-${kebab(r)}: ${s[r]};`).join('\n')
}

/** Contraste WCAG 2.x entre deux couleurs hex. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const x = v / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
  }
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number]
  return (l1 + 0.05) / (l2 + 0.05)
}
