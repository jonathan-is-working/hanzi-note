import { useEffect, useState } from 'react'
import { activityEvents } from '../../adapters/db'
import { now } from '../../app/clock'
import { heatmap, type HeatCell } from '../../domain/activity'
import { Heatmap } from '../components/Heatmap'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

const dateFr = () => { const d = now().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return d.charAt(0).toUpperCase() + d.slice(1) }

/** FR-SESSION-01 / FR-ACT-01 / FR-AUDIO-05. Héros unique du produit : le nombre d'épreuves et « Réviser ». */
export function TodayScreen() {
  const { snap, push } = useApp()
  const [cells, setCells] = useState<HeatCell[]>([])
  useEffect(() => {
    if (!snap) return
    const d = new Date(`${snap.today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 7 * 12)
    void activityEvents(d.toISOString().slice(0, 10)).then((ev) => setCells(heatmap(ev, snap.today)))
  }, [snap])

  const settings = <button className="icon-btn" aria-label="Paramètres" onClick={() => push({ name: 'settings' })}><Icon name="settings" /></button>
  if (!snap) return <><TopBar title="Aujourd’hui" large actions={settings} /><main className="page screen-enter" aria-busy="true" /></>
  const { counts, queue, entries } = snap
  const dueTotal = counts.due.reading + counts.due.writing + counts.due.listening
  const activeDays = cells.filter((c) => c.count > 0).length

  return (
    <>
      <TopBar title="Aujourd’hui" large actions={settings} />
      <main className="page screen-enter">
        <p className="body-l on-variant" style={{ margin: '0 4px 16px' }}>{dateFr()}</p>

        {entries.length === 0 ? (
          <section className="hero">
            <div className="empty" style={{ padding: '8px 0', color: 'inherit' }}>
              <Icon name="auto_stories" size={40} />
              <h2 className="headline-s emph" style={{ margin: 0 }}>Votre carnet est vide</h2>
              <p className="body-m" style={{ margin: 0 }}>Ajoutez les mots de votre cours pour commencer à réviser.</p>
            </div>
            <div className="stack" style={{ marginTop: 16 }}>
              <button className="btn filled m" onClick={() => push({ name: 'add' })}><Icon name="add" />Ajouter un mot</button>
              <button className="btn tonal m" onClick={() => push({ name: 'import' })}><Icon name="playlist_add" />Importer une liste</button>
            </div>
          </section>
        ) : (
          <section className="hero" aria-labelledby="today-count">
            <div className="count" id="today-count">
              <span className="display-l emph tnum">{queue.length}</span>
              <span className="title-l emph">{queue.length > 1 ? 'épreuves à faire' : queue.length === 1 ? 'épreuve à faire' : 'rien à faire maintenant'}</span>
            </div>
            <div className="skills tnum">
              <div><b>{counts.due.reading}</b><span className="body-s on-variant">Lecture</span></div>
              <div><b>{counts.due.writing}</b><span className="body-s on-variant">Écriture</span></div>
              <div><b>{counts.due.listening}</b><span className="body-s on-variant">Écoute</span></div>
            </div>
            <button className="btn filled m" disabled={queue.length === 0} onClick={() => push({ name: 'review' })}>
              <Icon name="play_arrow" />{queue.length ? 'Réviser' : 'Séance terminée'}
            </button>
            <p className="body-s" style={{ margin: '12px 4px 0' }}>
              {counts.newEligible} nouveau(x) éligible(s) · revus aujourd’hui : {counts.doneToday}
              {queue.length === 0 && dueTotal > 0 ? ' · les mots déjà évalués reviendront à la prochaine séance' : ''}
            </p>
          </section>
        )}

        {(counts.blockedAudio > 0 || counts.blockedContent > 0) && entries.length > 0 && (
          <div className="section">
            {counts.blockedAudio > 0 && (
              <p className="note body-m" style={{ margin: 0 }}><Icon name="hearing" size={20} />
                <span><b>Écoute indisponible pour {counts.blockedAudio} épreuve(s)</b> : audio à vérifier. Ouvrez un mot du carnet, écoutez-le et confirmez sa prononciation.</span></p>
            )}
            {counts.blockedContent > 0 && (
              <p className="note body-m" style={{ margin: 0 }}><Icon name="edit" size={20} /><span>{counts.blockedContent} épreuve(s) bloquée(s) : sens non défini.</span></p>
            )}
          </div>
        )}

        <section className="section" aria-labelledby="activity-title">
          <h2 id="activity-title" className="title-m emph">Activité · 12 semaines</h2>
          <div className="card">
            <Heatmap cells={cells} />
            <p className="body-s on-variant" style={{ margin: '12px 0 0' }}>{activeDays} jour(s) actif(s). Compte les épreuves évaluées, erreurs comprises, pas l’entraînement guidé. L’activité n’est pas la maîtrise.</p>
          </div>
        </section>
      </main>
    </>
  )
}
