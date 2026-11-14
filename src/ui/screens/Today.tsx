import { useEffect, useState } from 'react'
import { activityEvents } from '../../adapters/db'
import { heatmap, type HeatCell } from '../../domain/activity'
import { Heatmap } from '../components/Heatmap'
import { useApp } from '../AppContext'

/** FR-SESSION-01 / FR-ACT-01 / FR-AUDIO-05. */
export function TodayScreen() {
  const { snap, push } = useApp()
  const [cells, setCells] = useState<HeatCell[]>([])
  useEffect(() => {
    if (!snap) return
    const d = new Date(`${snap.today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 7 * 12)
    void activityEvents(d.toISOString().slice(0, 10)).then((ev) => setCells(heatmap(ev, snap.today)))
  }, [snap])
  if (!snap) return <p className="muted">Chargement…</p>
  const { counts, queue, entries } = snap
  const dueTotal = counts.due.reading + counts.due.writing + counts.due.listening
  return (
    <section className="today">
      {entries.length === 0 ? (
        <div className="card">
          <p>Votre carnet est vide.</p>
          <button className="primary" onClick={() => push({ name: 'add' })}>Ajouter un mot</button>{' '}
          <button onClick={() => push({ name: 'import' })}>Importer une liste</button>
        </div>
      ) : (
        <div className="card">
          <div className="stats">
            <div><b>{counts.due.reading}</b><span>Lecture dues</span></div>
            <div><b>{counts.due.writing}</b><span>Écriture dues</span></div>
            <div><b>{counts.due.listening}</b><span>Écoute dues</span></div>
            <div><b>{counts.newEligible}</b><span>Nouveaux éligibles</span></div>
          </div>
          <p className="muted small">
            Bloqués : {counts.blockedAudio} écoute (audio à vérifier) · {counts.blockedContent} sans sens défini · revus aujourd’hui : {counts.doneToday}
          </p>
          {counts.blockedAudio > 0 && <p className="note">Écoute indisponible : audio à vérifier (fiche du mot → prononciation).</p>}
          <button className="primary big" disabled={queue.length === 0} onClick={() => push({ name: 'review' })}>
            {queue.length ? `Réviser (${queue.length})` : dueTotal ? 'Rien d’autre aujourd’hui' : 'Rien à réviser'}
          </button>
          {queue.length === 0 && dueTotal > 0 && <p className="muted small">Les mots déjà évalués aujourd’hui reviendront lors d’une prochaine séance.</p>}
        </div>
      )}
      <div className="card">
        <h2>Activité · 12 semaines</h2>
        <Heatmap cells={cells} />
        <p className="muted small">Compte les épreuves évaluées (erreurs comprises), pas l’entraînement guidé. L’activité n’est pas la maîtrise.</p>
      </div>
    </section>
  )
}
