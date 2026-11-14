/**
 * Thème : mode (système / clair / sombre) × couleur (fond d'écran Material You / cinabre).
 * Le schéma est régénéré par Material Color Utilities et posé en variables CSS sur <html>.
 */
import { registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { CINNABAR_SEED, generateScheme, schemeToCss } from './scheme'

export type ThemeMode = 'system' | 'light' | 'dark'
export type ColorSource = 'wallpaper' | 'cinnabar'
export interface ThemeSettings { mode: ThemeMode; color: ColorSource }
export const DEFAULT_THEME: ThemeSettings = { mode: 'system', color: 'wallpaper' }

interface SystemInfo { dynamicColorAvailable: boolean; seed?: string; systemDark: boolean }
const SystemTheme = registerPlugin<{ getInfo(): Promise<SystemInfo> }>('SystemTheme')

let current: ThemeSettings = DEFAULT_THEME
let systemInfo: SystemInfo | null = null
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null

export async function readSystemInfo(): Promise<SystemInfo | null> {
  try { systemInfo = await SystemTheme.getInfo() } catch { systemInfo = null }
  return systemInfo
}
export const dynamicColorAvailable = () => systemInfo?.dynamicColorAvailable === true && !!systemInfo.seed

function isDark(mode: ThemeMode) {
  return mode === 'dark' || (mode === 'system' && (media?.matches ?? systemInfo?.systemDark ?? false))
}

/** Applique le thème (synchrone : à appeler avant le premier rendu pour éviter un flash). */
export function applyTheme(t: ThemeSettings = current) {
  current = t
  const dark = isDark(t.mode)
  const seed = t.color === 'wallpaper' && systemInfo?.seed ? systemInfo.seed : CINNABAR_SEED
  const scheme = generateScheme(seed, dark)
  let style = document.getElementById('md-scheme') as HTMLStyleElement | null
  if (!style) { style = document.createElement('style'); style.id = 'md-scheme'; document.head.appendChild(style) }
  style.textContent = `:root{${schemeToCss(scheme)}color-scheme:${dark ? 'dark' : 'light'};}`
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', scheme.surface)
  // Icônes des barres système lisibles sur la surface de l'app (mode forcé ≠ mode système possible).
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined)
}

media?.addEventListener('change', () => { if (current.mode === 'system') applyTheme() })
// Le fond d'écran peut changer pendant que l'app est en arrière-plan.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && current.color === 'wallpaper') void readSystemInfo().then(() => applyTheme())
})
