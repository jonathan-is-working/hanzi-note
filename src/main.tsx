import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Crochets de test e2e (pilotage DevTools), absents de la build normale.
if (import.meta.env.VITE_E2E === '1') {
  void Promise.all([import('./app/clock'), import('./app/services'), import('./adapters/db')]).then(([clock, services, db]) => {
    ;(window as unknown as Record<string, unknown>).__hn = { clock, services, db }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
