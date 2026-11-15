import { useEffect, useMemo, useState } from 'react'
import { activityEvents, reviewsByDay, trainingByDay } from '../../adapters/db'
import { now } from '../../app/clock'
import { heatmap, type HeatCell } from '../../domain/activity'
import { lastDays, stageOf, STAGES, type CardLite, type Stage } from '../../domain/dashboard'
import { Heatmap } from '../components/Heatmap'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

const dateFr = () => { const d = now().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return d.charAt(0).toUpperCase() + d.slice(1) }
// Rampe séquentielle à une teinte (primary), du plus clair au plus foncé : nouveaux → maîtrisés.
const STAGE_FILL: Record<Stage, string> = {
  new: 'color-mix(in srgb, var(--md-sys-color-primary) 22%, var(--md-sys-color-surface-container-highest))',
  learning: 'color-mix(in srgb, var(--md-sys-color-primary) 48%, var(--md-sys-color-surface-container-highest))',
  known: 'color-mix(in srgb, var(--md-sys-color-primary) 74%, var(--md-sys-color-surface-container-highest))',
  mastered: 'var(--md-sys-color-primary)',
}

/** Tableau de bord : héros (à faire), progression du carnet, 7 jours, compétences, activité. */
export function TodayScreen() {
  const { snap, push } = useApp()
  const [cells, setCells] = useState<HeatCell[]>([])
  const [week, setWeek] = useState<Array<{ day: string; reviews: number; training: number }>>([])
  const [tapped, setTapped] = useState<string | null>(null)

  useEffect(() => {
    if (!snap) return
    const d = new Date(`${snap.today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 7 * 12)
    void activityEvents(d.toISOString().slice(0, 10)).then((ev) => setCells(heatmap(ev, snap.today)))
    const days = lastDays(snap.today, 7)
    void Promise.all([reviewsByDay(days[0]!), trainingByDay(days[0]!)]).then(([r, t]) => {
      const get = (rows: Array<{ local_date: string; n: number }>, day: string) => Number(rows.find((x) => x.local_date === day)?.n ?? 0)
      setWeek(days.map((day) => ({ day, reviews: get(r, day), training: get(t, day) })))
    })
  }, [snap])

  // Stade d'un mot : lecture et écriture, plus l'écoute si elle a été introduite.
  const stages = useMemo(() => {
    const out: Record<Stage, number> = { new: 0, learning: 0, known: 0, mastered: 0 }
    for (const e of snap?.entries ?? []) {
      const cards = (snap?.states ?? [])
        .filter((s) => s.entry_revision_id === e.id && (s.skill !== 'listening' || s.scheduler_card_json))
        .map((s) => (s.scheduler_card_json ? (JSON.parse(s.scheduler_card_json) as CardLite) : null))
      out[stageOf(cards)]++
    }
    return out
  }, [snap])

  const skills = useMemo(() => (['reading', 'writing', 'listening'] as const).map((k) => {
    const st = (snap?.states ?? []).filter((s) => s.skill === k)
    return { k, label: { reading: 'Lecture', writing: 'Écriture', listening: 'Écoute' }[k], intro: st.filter((s) => s.scheduler_card_json).length, total: st.length, due: snap?.counts.due[k] ?? 0 }
  }), [snap])

  const settings = <button className="icon-btn" aria-label="Paramètres" onClick={() => push({ name: 'settings' })}><Icon name="settings" /></button>
  if (!snap) return <><TopBar title="Aujourd’hui" large actions={settings} /><main className="page screen-enter" aria-busy="true" /></>
  const { queue, entries } = snap
  const total = entries.length
  const maxDay = Math.max(1, ...week.map((d) => d.reviews + d.training))

  return (
    <>
      <TopBar title="Aujourd’hui" large actions={settings} />
      <main className="page screen-enter">
        <p className="body-l on-variant" style={{ margin: '0 4px 16px' }}>{dateFr()}</p>

        {total === 0 ? (
          <section className="hero">
            <div className="empty" style={{ padding: '8px 0', color: 'inherit' }}>
              <Icon name="auto_stories" size={40} />
              <h2 className="headline-s emph" style={{ margin: 0 }}>Votre carnet est vide</h2>
              <p className="body-m" style={{ margin: 0 }}>Ajoutez les mots de votre cours pour commencer.</p>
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
              <span className="title-l emph">{queue.length === 0 ? 'tout est à jour' : queue.length === 1 ? 'révision à faire' : 'révisions à faire'}</span>
            </div>
            <div className="stack" style={{ marginTop: 20 }}>
              {queue.length > 0 && <button className="btn filled m" onClick={() => push({ name: 'review' })}><Icon name="play_arrow" />Réviser</button>}
              <button className={queue.length > 0 ? 'btn tonal m' : 'btn filled m'} onClick={() => push({ name: 'training' })}><Icon name="school" />S’entraîner librement</button>
            </div>
          </section>
        )}

        {total > 0 && (
          <>
            <section className="section" aria-labelledby="prog-title">
              <h2 id="prog-title" className="title-m emph">Progression</h2>
              <div className="card stack">
                <div className="row-wrap" style={{ alignItems: 'baseline', gap: 8 }}><span className="headline-m emph tnum">{total}</span><span className="body-m on-variant">mots dans le carnet</span></div>
                <div className="stagebar" role="img" aria-label={STAGES.map((s) => `${s.label} : ${stages[s.id]}`).join(', ')}>
                  {STAGES.filter((s) => stages[s.id] > 0).map((s) => <span key={s.id} style={{ flexGrow: stages[s.id], background: STAGE_FILL[s.id] }} title={`${s.label} : ${stages[s.id]}`} />)}
                </div>
                <ul className="legend">
                  {STAGES.map((s) => <li key={s.id}><span className="swatch" style={{ background: STAGE_FILL[s.id] }} /><span className="body-m">{s.label}</span><b className="title-s tnum">{stages[s.id]}</b></li>)}
                </ul>
              </div>
            </section>

            <section className="section" aria-labelledby="week-title">
              <h2 id="week-title" className="title-m emph">7 derniers jours</h2>
              <div className="card">
                {week.every((d) => d.reviews + d.training === 0) ? <p className="body-m on-variant" style={{ margin: 0 }}>Aucun exercice ces 7 derniers jours.</p> : <>
                <div className="weekbars" role="group" aria-label="Exercices par jour">
                  {week.map((d) => {
                    const label = new Date(`${d.day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
                    const sum = d.reviews + d.training
                    return (
                      <button key={d.day} className="wb" aria-label={`${label} : ${d.reviews} révision(s), ${d.training} entraînement(s)`} onClick={() => setTapped(tapped === d.day ? null : d.day)}>
                        <span className="wb-val label-m tnum" style={{ visibility: tapped === d.day || (tapped === null && d.day === snap.today) ? 'visible' : 'hidden' }}>{sum}</span>
                        <span className="wb-col" style={{ height: `${(sum / maxDay) * 100}%` }}>
                          {d.training > 0 && <span style={{ flexGrow: d.training, background: 'var(--md-sys-color-tertiary)' }} />}
                          {d.reviews > 0 && <span style={{ flexGrow: d.reviews, background: 'var(--md-sys-color-primary)' }} />}
                        </span>
                        <span className="label-m on-variant">{label}</span>
                      </button>
                    )
                  })}
                </div>
                <ul className="legend" style={{ marginTop: 12 }}>
                  <li><span className="swatch" style={{ background: 'var(--md-sys-color-primary)' }} /><span className="body-m">Révisions</span><b className="title-s tnum">{week.reduce((s, d) => s + d.reviews, 0)}</b></li>
                  <li><span className="swatch" style={{ background: 'var(--md-sys-color-tertiary)' }} /><span className="body-m">Entraînement</span><b className="title-s tnum">{week.reduce((s, d) => s + d.training, 0)}</b></li>
                </ul></>}
              </div>
            </section>

            <section className="section" aria-labelledby="skills-title">
              <h2 id="skills-title" className="title-m emph">Compétences</h2>
              <div className="skill-tiles">
                {skills.map((s) => (
                  <div key={s.k} className="card">
                    <span className="body-m on-variant">{s.label}</span>
                    <span className="headline-s emph tnum">{s.intro}<span className="body-m on-variant"> / {s.total}</span></span>
                    <span className="minibar"><span style={{ width: `${s.total ? (s.intro / s.total) * 100 : 0}%` }} /></span>
                    <span className="body-s on-variant tnum">{s.due} dû(s)</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="section" aria-labelledby="activity-title">
              <h2 id="activity-title" className="title-m emph">Activité · 12 semaines</h2>
              <div className="card"><Heatmap cells={cells} /></div>
            </section>
          </>
        )}
      </main>
    </>
  )
}
