import { useState } from 'react'
import { TopBar } from '../m3/components'
import { useApp } from '../AppContext'
import * as db from '../../adapters/db'
import * as F from '../../domain/fsrs'
import golden from '../../domain/fixtures/fsrs-golden.json'
import { StrokeProbe } from '../../probes/StrokeProbe'
import { CanvasProbe } from '../../probes/CanvasProbe'
import { TtsProbe } from '../../probes/TtsProbe'

/** Contrôles non destructifs + sondes M0 (traits, canvas, TTS). */
export function DiagnosticScreen() {
  const { back } = useApp()
  const [out, setOut] = useState<string[]>([])
  const add = (s: string) => setOut((o) => [s, ...o])
  const integrity = async () => {
    const r = await db.integrityCheck()
    add(r.mismatches.length ? `INCOHÉRENCE : ${JSON.stringify(r.mismatches.slice(0, 5))}` : `Cohérence OK : ${r.checked} états, nb de révisions = événements`)
  }
  const fsrs = async () => {
    const steps = await F.runGoldenSequence()
    add(JSON.stringify(steps) === JSON.stringify(golden) ? `FSRS OK : séquence de référence identique (${F.SCHEDULER_LIBRARY} ${F.SCHEDULER_LIBRARY_VERSION}, ${F.SCHEDULER_MODEL})` : 'FSRS : ÉCART avec la séquence de référence')
  }
  return (
    <>
    <TopBar title="Diagnostic" onBack={back} />
    <main className="page no-nav screen-enter stack">
      <div className="card">
        <div className="row-wrap"><button className="btn tonal s" onClick={() => void integrity()}>Vérifier la cohérence</button><button className="btn tonal s" onClick={() => void fsrs()}>Vérifier FSRS</button></div>
        <ul className="body-m">{out.map((o, i) => <li key={i}>{o}</li>)}</ul>
        <p className="body-s on-variant">Schéma {db.SCHEMA_VERSION} · {navigator.userAgent}</p>
      </div>
      <StrokeProbe />
      <CanvasProbe />
      <TtsProbe />
    </main>
    </>
  )
}
