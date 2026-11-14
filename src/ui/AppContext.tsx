import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { loadSnapshot, type Snapshot } from '../app/services'

export type Route =
  | { name: 'today' } | { name: 'notebook' } | { name: 'add'; word?: string } | { name: 'import' }
  | { name: 'entry'; id: string } | { name: 'review' } | { name: 'settings' } | { name: 'licenses' } | { name: 'diagnostic' }

interface Ctx {
  route: Route
  push: (r: Route) => void
  back: () => void
  resetTo: (r: Route) => void
  snap: Snapshot | null
  error: string | null
  reload: () => Promise<Snapshot | null>
  toast: (msg: string) => void
}

const AppCtx = createContext<Ctx | null>(null)
export const useApp = () => useContext(AppCtx)!

/**
 * Navigation par pile synchronisée avec history : le bouton retour Android
 * (WebView) dépile un écran au lieu de quitter l'application.
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'today' }])
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toastMsg, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const reload = useCallback(async () => {
    try { const s = await loadSnapshot(); setSnap(s); setError(null); return s }
    catch (e) { setError(String((e as Error).message ?? e)); return null }
  }, [])

  useEffect(() => {
    void reload()
    const onVis = () => { if (document.visibilityState === 'visible') void reload() }
    const onPop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('popstate', onPop)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('popstate', onPop) }
  }, [reload])

  const push = useCallback((r: Route) => { history.pushState(null, ''); setStack((s) => [...s, r]) }, [])
  const back = useCallback(() => history.back(), [])
  const resetTo = useCallback((r: Route) => {
    setStack((s) => { if (s.length > 1) history.go(-(s.length - 1)); return [r] })
  }, [])
  const toast = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 3500) }, [])

  return (
    <AppCtx.Provider value={{ route: stack.at(-1)!, push, back, resetTo, snap, error, reload, toast }}>
      {children}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  )
}
