import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/theme/m3.css'
import './ui/theme/app.css'
import App from './App.tsx'
import { getSetting } from './adapters/db'
import { applyTheme, DEFAULT_THEME, readSystemInfo, type ThemeSettings } from './ui/theme/theme'

// Crochets de test e2e (pilotage DevTools), absents de la build normale.
if (import.meta.env.VITE_E2E === '1') {
  void Promise.all([import('./app/clock'), import('./app/services'), import('./adapters/db')]).then(([clock, services, db]) => {
    ;(window as unknown as Record<string, unknown>).__hn = { clock, services, db }
  })
}

// Thème appliqué AVANT le premier rendu (défauts), puis affiné (fond d'écran + préférence enregistrée).
applyTheme(DEFAULT_THEME)
void Promise.all([readSystemInfo(), getSetting<ThemeSettings>('theme', DEFAULT_THEME).catch(() => DEFAULT_THEME)])
  .then(([, t]) => applyTheme(t))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
