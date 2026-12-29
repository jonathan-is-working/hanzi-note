import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/theme/m3.css'
import './ui/theme/app.css'
import App from './App.tsx'
import { getSetting } from './adapters/db'
import { applyHanziFont, applyTheme, DEFAULT_HANZI_FONT, DEFAULT_THEME, readSystemInfo, type HanziFont, type ThemeSettings } from './ui/theme/theme'
import { setLang, type LangPref } from './i18n'
import { DEFAULT_LANG } from './ui/language'

// e2e test hooks (DevTools driving), absent from the regular build.
if (import.meta.env.VITE_E2E === '1') {
  void Promise.all([import('./app/clock'), import('./app/services'), import('./adapters/db')]).then(([clock, services, db]) => {
    ;(window as unknown as Record<string, unknown>).__hn = { clock, services, db }
  })
}

// Theme applied BEFORE first render (defaults), then refined (wallpaper + saved preference).
applyTheme(DEFAULT_THEME)
void Promise.all([readSystemInfo(), getSetting<ThemeSettings>('theme', DEFAULT_THEME).catch(() => DEFAULT_THEME)])
  .then(([, t]) => applyTheme(t))
void getSetting<HanziFont>('hanzi_font', DEFAULT_HANZI_FONT).then(applyHanziFont, () => undefined)
// Language: system default first, then the saved preference.
setLang(DEFAULT_LANG)
void getSetting<LangPref>('language', DEFAULT_LANG).then(setLang, () => undefined)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
