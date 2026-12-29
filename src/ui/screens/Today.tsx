import { useEffect, useMemo, useState } from 'react'
import { activityEvents, reviewsByDay, setSetting, trainingByDay } from '../../adapters/db'
import { now } from '../../app/clock'
import { getReviewMode } from '../../app/services'
import { heatmap, type HeatCell } from '../../domain/activity'
import { lastDays, stageOf, STAGES, type CardLite, type Stage } from '../../domain/dashboard'
import { formatDate, locale, meaningOf, t } from '../../i18n'
import { toMarked } from '../../domain/pinyin'
import { MODE_SKILLS, REVIEW_MODES, type ReviewMode } from '../../domain/reviewPolicy'
import { Heatmap } from '../components/Heatmap'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

const today = () => { const d = formatDate(now(), { weekday: 'long', day: 'numeric', month: 'long' }); return d.charAt(0).toUpperCase() + d.slice(1) }
// Single-hue sequential ramp (primary), light to dark: new → mastered.
const STAGE_FILL: Record<Stage, string> = {
  new: 'color-mix(in srgb, var(--md-sys-color-primary) 22%, var(--md-sys-color-surface-container-highest))',
  learning: 'color-mix(in srgb, var(--md-sys-color-primary) 48%, var(--md-sys-color-surface-container-highest))',
  known: 'color-mix(in srgb, var(--md-sys-color-primary) 74%, var(--md-sys-color-surface-container-highest))',
  mastered: 'var(--md-sys-color-primary)',
}

const HARD_SHOWN = 8

/** Dashboard: hero (due), notebook progress, last 7 days, skills, activity. */
export function TodayScreen() {
  const { snap, push } = useApp()
  const [cells, setCells] = useState<HeatCell[]>([])
  const [week, setWeek] = useState<Array<{ day: string; reviews: number; training: number }>>([])
  const [mode, setMode] = useState<ReviewMode>('mix')
  useEffect(() => { void getReviewMode().then(setMode) }, [])
  const chooseMode = (m: ReviewMode) => { setMode(m); void setSetting('review_mode', m) }
  const [allHard, setAllHard] = useState(false)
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

  // Word stage: reading and writing, plus listening once introduced.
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
    return { k, label: t(`skill.${k}`), intro: st.filter((s) => s.scheduler_card_json).length, total: st.length, due: snap?.counts.due[k] ?? 0 }
  }), [snap])

  const settings = <button className="icon-btn" aria-label={t('action.settings')} onClick={() => push({ name: 'settings' })}><Icon name="settings" /></button>
  if (!snap) return <><TopBar title={t('today.title')} large actions={settings} /><main className="page screen-enter" aria-busy="true" /></>
  const { queues, entries, counts, mastery } = snap
  const queue = queues[mode]
  const total = entries.length
  const gradable = mastery.good + mastery.unseen + mastery.hard.length
  const parts = [
    { id: 'good', n: mastery.good, fill: 'var(--md-sys-color-primary)' },
    { id: 'hard', n: mastery.hard.length, fill: 'var(--md-sys-color-error)' },
    { id: 'unseen', n: mastery.unseen, fill: 'color-mix(in srgb, var(--md-sys-color-on-surface-variant) 30%, var(--md-sys-color-surface-container-highest))' },
  ] as const
  const byId = new Map(entries.map((e) => [e.id, e]))
  const hardest = mastery.hard.slice(0, allHard ? undefined : HARD_SHOWN).map((d) => ({ d, entry: byId.get(d.id)! }))
  const due = MODE_SKILLS[mode].reduce((n, k) => n + counts.due[k], 0)
  const maxDay = Math.max(1, ...week.map((d) => d.reviews + d.training))

  return (
    <>
      <TopBar title={t('today.title')} large actions={settings} />
      <main className="page screen-enter">
        <p className="body-l on-variant" style={{ margin: '0 4px 16px' }}>{today()}</p>

        {total === 0 ? (
          <section className="hero">
            <div className="empty" style={{ padding: '8px 0', color: 'inherit' }}>
              <Icon name="auto_stories" size={40} />
              <h2 className="headline-s emph" style={{ margin: 0 }}>{t('today.emptyTitle')}</h2>
              <p className="body-m" style={{ margin: 0 }}>{t('today.emptyBody')}</p>
            </div>
            <div className="stack" style={{ marginTop: 16 }}>
              <button className="btn filled m" onClick={() => push({ name: 'add' })}><Icon name="add" />{t('action.addWord')}</button>
              <button className="btn tonal m" onClick={() => push({ name: 'import' })}><Icon name="playlist_add" />{t('action.importList')}</button>
            </div>
          </section>
        ) : (
          <section className="hero" aria-labelledby="today-count">
            <div className="count" id="today-count">
              <span className="display-l emph tnum">{due}</span>
              <span className="title-l emph">{due === 0 ? t('today.allDone') : t('today.due', { n: due })}</span>
            </div>
            <div className="cbg" role="radiogroup" aria-label={t('mode.label')} style={{ marginTop: 20 }}>
              {REVIEW_MODES.map((m) => <button key={m} role="radio" aria-checked={mode === m} onClick={() => chooseMode(m)}>{t(`mode.${m}`)}</button>)}
            </div>
            <p className="body-m" style={{ margin: '8px 4px 0' }}>{t(`mode.${mode}Sub`)}</p>
            <div className="stack" style={{ marginTop: 16 }}>
              {queue.length > 0 && <button className="btn filled m" onClick={() => push({ name: 'review', mode })}><Icon name="play_arrow" />{t('today.review')}</button>}
              <button className={queue.length > 0 ? 'btn tonal m' : 'btn filled m'} onClick={() => push({ name: 'training' })}><Icon name="school" />{t('today.train')}</button>
            </div>
          </section>
        )}

        {total > 0 && (
          <>
            <section className="section" aria-labelledby="mastery-title">
              <h2 id="mastery-title" className="title-m emph">{t('mastery.title')}</h2>
              <div className="card stack">
                <div className="row-wrap" style={{ alignItems: 'baseline', gap: 8 }}><span className="headline-m emph tnum">{mastery.good} / {gradable}</span><span className="body-m on-variant">{t('mastery.goodWords')}</span></div>
                <div className="stagebar" role="img" aria-label={parts.map((p) => `${t(`mastery.${p.id}`)}: ${p.n}`).join(', ')}>
                  {parts.filter((p) => p.n > 0).map((p) => <span key={p.id} style={{ flexGrow: p.n, background: p.fill }} />)}
                </div>
                <ul className="legend">
                  {parts.map((p) => <li key={p.id}><span className="swatch" style={{ background: p.fill }} /><span className="body-m">{t(`mastery.${p.id}`)}</span><b className="title-s tnum">{p.n}</b></li>)}
                </ul>
                {mastery.hard.length > 0 && <button className="btn filled m" onClick={() => push({ name: 'review', weakOnly: true })}><Icon name="play_arrow" />{t('mastery.work', { n: mastery.hard.length })}</button>}
              </div>
              {hardest.length > 0 && (
                <ul className="list entries" style={{ marginTop: 8 }}>
                  {hardest.map(({ entry: e, d }) => (
                    <li key={e.id}>
                      <button className="item two entry-row" onClick={() => push({ name: 'entry', id: e.id, ids: hardest.map((x) => x.entry.id) })}>
                        <span className="hz hz-m" lang="zh-CN" translate="no">{e.simplified}</span>
                        <span className="grow">
                          <span className="body-l">{toMarked(e.pinyin_canonical, ' ')} · {meaningOf(e, true)}</span>
                          <span className="body-m supporting ellipsis">{d.skills.map((k) => t(`skill.${k}`)).join(' · ')}</span>
                        </span>
                        {d.misses > 0 && <span className="label-m tnum on-variant">{d.misses} × Again</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {mastery.hard.length > HARD_SHOWN && <button className="btn text s" onClick={() => setAllHard(!allHard)}>{t(allHard ? 'mastery.less' : 'mastery.all')}</button>}
            </section>

            <section className="section" aria-labelledby="prog-title">
              <h2 id="prog-title" className="title-m emph">{t('today.progress')}</h2>
              <div className="card stack">
                <div className="row-wrap" style={{ alignItems: 'baseline', gap: 8 }}><span className="headline-m emph tnum">{total}</span><span className="body-m on-variant">{t('today.words', { n: total })}</span></div>
                <div className="stagebar" role="img" aria-label={STAGES.map((s) => `${t(`stage.${s}`)}: ${stages[s]}`).join(', ')}>
                  {STAGES.filter((s) => stages[s] > 0).map((s) => <span key={s} style={{ flexGrow: stages[s], background: STAGE_FILL[s] }} title={`${t(`stage.${s}`)}: ${stages[s]}`} />)}
                </div>
                <ul className="legend">
                  {STAGES.map((s) => <li key={s}><span className="swatch" style={{ background: STAGE_FILL[s] }} /><span className="body-m">{t(`stage.${s}`)}</span><b className="title-s tnum">{stages[s]}</b></li>)}
                </ul>
              </div>
            </section>

            <section className="section" aria-labelledby="week-title">
              <h2 id="week-title" className="title-m emph">{t('today.week')}</h2>
              <div className="card">
                {week.every((d) => d.reviews + d.training === 0) ? <p className="body-m on-variant" style={{ margin: 0 }}>{t('today.weekEmpty')}</p> : <>
                <div className="weekbars" role="group" aria-label={t('today.perDay')}>
                  {week.map((d) => {
                    const label = new Date(`${d.day}T12:00:00Z`).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '')
                    const sum = d.reviews + d.training
                    return (
                      <button key={d.day} className="wb" aria-label={t('today.dayLabel', { day: label, reviews: d.reviews, training: d.training })} onClick={() => setTapped(tapped === d.day ? null : d.day)}>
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
                  <li><span className="swatch" style={{ background: 'var(--md-sys-color-primary)' }} /><span className="body-m">{t('today.reviews')}</span><b className="title-s tnum">{week.reduce((s, d) => s + d.reviews, 0)}</b></li>
                  <li><span className="swatch" style={{ background: 'var(--md-sys-color-tertiary)' }} /><span className="body-m">{t('today.training')}</span><b className="title-s tnum">{week.reduce((s, d) => s + d.training, 0)}</b></li>
                </ul></>}
              </div>
            </section>

            <section className="section" aria-labelledby="skills-title">
              <h2 id="skills-title" className="title-m emph">{t('today.skills')}</h2>
              <div className="skill-tiles">
                {skills.map((s) => (
                  <div key={s.k} className="card">
                    <span className="body-m on-variant">{s.label}</span>
                    <span className="headline-s emph tnum">{s.intro}<span className="body-m on-variant"> / {s.total}</span></span>
                    <span className="minibar"><span style={{ width: `${s.total ? (s.intro / s.total) * 100 : 0}%` }} /></span>
                    <span className="body-s on-variant tnum">{t('today.dueCount', { n: s.due })}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="section" aria-labelledby="activity-title">
              <h2 id="activity-title" className="title-m emph">{t('today.activity')}</h2>
              <div className="card"><Heatmap cells={cells} /></div>
            </section>
          </>
        )}
      </main>
    </>
  )
}
