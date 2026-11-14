import { useEffect, useSyncExternalStore } from 'react'
import { StrokeProbe } from './probes/StrokeProbe'
import { CanvasProbe } from './probes/CanvasProbe'
import { TtsProbe } from './probes/TtsProbe'
import { DataProbe } from './probes/DataProbe'
import { getLines, log, subscribe } from './probes/log'
import { STROKE_DATA_MANIFEST } from './adapters/strokes'
import './App.css'

/** M0 — banc d'essai : un écran, six sondes, un journal. Pas de produit. */
export default function App() {
  const lines = useSyncExternalStore(subscribe, () => getLines().length)
  useEffect(() => {
    log('ENV', 'INFO', 'environnement', {
      userAgent: navigator.userAgent, online: navigator.onLine, screen: `${screen.width}x${screen.height}`, dpr: window.devicePixelRatio,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone, strokeData: `${STROKE_DATA_MANIFEST.source}@${STROKE_DATA_MANIFEST.version}`,
    })
  }, [])
  return (
    <main>
      <h1>HanziNote · M0</h1>
      <StrokeProbe />
      <CanvasProbe />
      <TtsProbe />
      <DataProbe />
      <section>
        <h2>Journal ({lines})</h2>
        <ol className="log">
          {[...getLines()].reverse().slice(0, 60).map((l, i) => (
            <li key={i} className={l.verdict}><b>{l.verdict}</b> [{l.probe}] {l.message}{l.data === undefined ? '' : ` ${JSON.stringify(l.data).slice(0, 300)}`}</li>
          ))}
        </ol>
      </section>
    </main>
  )
}
