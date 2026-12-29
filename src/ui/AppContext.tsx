import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { seedIfEmpty } from '../app/seed'
import { loadSnapshot, type Snapshot } from '../app/services'
import type { ReviewMode } from '../domain/reviewPolicy'

export type Route =
  | { name: 'today' } | { name: 'notebook' } | { name: 'add'; word?: string } | { name: 'import' }
  | { name: 'entry'; id: string; ids?: string[] } | { name: 'review'; mode?: ReviewMode; weakOnly?: boolean } | { name: 'settings' } | { name: 'licenses' } | { name: 'training' }

interface Ctx {
  route: Route
  push: (r: Route) => void
  back: () => void
  /** Replaces the current screen (no history entry). */
  replace: (r: Route) => void
  resetTo: (r: Route) => void
  snap: Snapshot | null
  error: string | null
  reload: () => Promise<Snapshot | null>
  toast: (msg: string) => void
}

const AppCtx = createContext<Ctx | null>(null)
export const useApp = () => useContext(AppCtx)!

/**
 * Stack navigation synced with history: the Android back button
 * (WebView) pops a screen instead of leaving the app.
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'today' }])
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toastMsg, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  // Only the LATEST reload result is applied (responses may arrive out of order).
  const seq = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++seq.current
    try { const s = await loadSnapshot(); if (mine === seq.current) { setSnap(s); setError(null) } return s }
    catch (e) { if (mine === seq.current) setError(String((e as Error).message ?? e)); return null }
  }, [])

  useEffect(() => {
    void seedIfEmpty().catch(() => undefined).then(reload)
    const onVis = () => { if (document.visibilityState === 'visible') void reload() }
    const onPop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('popstate', onPop)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('popstate', onPop) }
  }, [reload])

  const push = useCallback((r: Route) => { history.pushState(null, ''); setStack((s) => [...s, r]) }, [])
  const back = useCallback(() => history.back(), [])
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), [])
  const resetTo = useCallback((r: Route) => {
    setStack((s) => { if (s.length > 1) history.go(-(s.length - 1)); return [r] })
  }, [])
  const toast = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 3500) }, [])

  return (
    <AppCtx.Provider value={{ route: stack.at(-1)!, push, back, replace, resetTo, snap, error, reload, toast }}>
      {children}
      <div aria-live="polite" className="visually-hidden-live">{toastMsg && <div className="snackbar body-m" role="status">{toastMsg}</div>}</div>
    </AppCtx.Provider>
  )
}
