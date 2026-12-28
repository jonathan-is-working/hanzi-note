import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as db from '../../adapters/db'
import { speak } from '../../adapters/tts'
import { now } from '../../app/clock'
import { getVoiceName } from '../../app/services'
import { toMarked } from '../../domain/pinyin'
import { localDateOf } from '../../domain/reviewPolicy'
import * as R from '../../domain/strokeRecorder'
import { answerDrill, resumeDrill, startDrill, type Drill, type Face, type TrainingWord } from '../../domain/training'
import { meaningOf, t } from '../../i18n'
import { AudioButton } from '../components/AudioButton'
import { StrokeLoop, StrokeTrainer } from '../components/StrokeTrainer'
import { StylusToggle, WritingCanvas } from '../components/WritingCanvas'
import { countThemes, Progress, ThemeSelect, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

/** Drill in progress, kept for the day so that leaving the app loses nothing. */
interface SavedDrill { date: string; theme: string | null; drill: Drill }
const DRILL_KEY = 'training_drill'

/** Free training: pick a theme and go through every word once, aiming for no miss (outside the SRS schedule). */
export function TrainingScreen() {
  const { snap, back } = useApp()
  const [theme, setTheme] = useState<string | null>(null)
  const [run, setRun] = useState<{ drill: Drill; voiceName: string | null } | null>(null)

  const themes = useMemo(() => countThemes(snap?.entries ?? []), [snap])
  const words: TrainingWord[] = useMemo(() => (snap?.entries ?? []).filter((e) => !theme || e.theme === theme), [snap, theme])

  const start = async () => {
    const [voiceName, saved] = await Promise.all([getVoiceName(), db.getSetting<SavedDrill | null>(DRILL_KEY, null)])
    const ids = words.map((w) => w.id)
    const resumed = saved?.drill && saved.date === localDateOf(now()).local_date && saved.theme === theme ? resumeDrill(saved.drill, ids) : null
    setRun({ drill: resumed ?? startDrill(ids), voiceName })
  }

  if (run) return <Session words={words} theme={theme} initial={run.drill} voiceName={run.voiceName} onExit={() => setRun(null)} />
  return (
    <>
      <TopBar title={t('training.title')} onBack={back} />
      <main className="page no-nav screen-enter">
        {themes.length > 0 && (
          <section className="section" aria-labelledby="t-theme" style={{ marginTop: 8 }}>
            <h2 id="t-theme" className="title-s on-variant">{t('training.words')}</h2>
            <ThemeSelect themes={themes} total={snap?.entries.length ?? 0} value={theme} onChange={setTheme} label={t('training.words')} />
          </section>
        )}
        <div className="sticky-actions">
          <button className="btn filled m block" disabled={!words.length} onClick={() => void start()}>
            <Icon name="play_arrow" />{t('training.start', { n: words.length })}
          </button>
        </div>
      </main>
    </>
  )
}

function Face({ face, w, big, voiceName }: { face: Face; w: TrainingWord; big?: boolean; voiceName: string | null }) {
  if (face === 'hanzi') return <span className={big ? 'hz-hero' : 'hz-l'} lang="zh-CN" translate="no" style={big ? { fontSize: [...w.simplified].length <= 2 ? 84 : 56 } : undefined}>{w.simplified}</span>
  if (face === 'pinyin') return <span className={big ? 'headline-m' : 'headline-s'}>{toMarked(w.pinyin_canonical, ' ')}</span>
  if (face === 'sens') return <span className={big ? 'headline-s' : 'body-l'} style={{ maxWidth: '28ch' }}>{meaningOf(w)}</span>
  return <button className="btn tonal m" onClick={() => void speak(w.simplified, voiceName).catch(() => undefined)}><Icon name="volume_up" />{t('common.listen')}</button>
}

/**
 * A practice card: shown face → answer (free drawing when the answer is the character)
 * → reveal → self-report. Single-screen no-scroll layout with pinned action dock.
 * Used by the retry after Again in review (no SRS side effect).
 */
export function PracticeCard({ word, from, to, voiceName, onResult, dockExtra }: {
  word: TrainingWord
  from: Face
  to: Face
  voiceName: string | null
  onResult: (correct: boolean) => void
  dockExtra?: ReactNode
}) {
  const [revealed, setRevealed] = useState(false)
  const [showStrokes, setShowStrokes] = useState(false)
  const [rec, setRec] = useState(R.emptyRecorder)
  const writes = to === 'hanzi'
  const zones = Math.max(1, [...word.simplified].length)
  useEffect(() => { if (from === 'audio') void speak(word.simplified, voiceName).catch(() => undefined) }, [word, from, voiceName])

  const answerCard = (
    <div className="answer-box">
      <span className="visually-hidden" lang="zh-CN" translate="no">{word.simplified}</span>
      {!showStrokes && <StrokeLoop text={word.simplified} />}
      {word.traditional && word.traditional !== word.simplified && <span className="body-s on-variant" lang="zh-TW" translate="no">{word.traditional}</span>}
      <span className="headline-s">{toMarked(word.pinyin_canonical, ' ')}</span>
      <span className="body-l">{meaningOf(word)}</span>
      {word.notes && <span className="body-m on-variant">{word.notes}</span>}
      <div className="audio-row">
        <AudioButton text={word.simplified} voiceName={voiceName} />
        <button type="button" className={`btn s ${showStrokes ? 'tonal' : 'outlined'}`} aria-pressed={showStrokes} onClick={() => setShowStrokes((v) => !v)}>
          <Icon name="gesture" />{showStrokes ? t('training.hideStrokes') : t('training.strokes')}
        </button>
      </div>
    </div>
  )

  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <>
            <div className={`prompt-hz ${writes ? 'compact' : ''}`}>
              <Face face={from} w={word} big voiceName={voiceName} />
              {from === 'pinyin' && to === 'hanzi' && <span className="body-l on-variant">{meaningOf(word)}</span>}
              {from === 'pinyin' && <div className="audio-row"><AudioButton text={word.simplified} voiceName={voiceName} /></div>}
            </div>
            {writes && (
              <>
                <WritingCanvas zones={zones} state={rec} setState={setRec} />
                <div className="canvas-tools">
                  <button className="btn outlined s" disabled={!rec.strokes.length} onClick={() => setRec(R.undo)}><Icon name="undo" />{t('review.undoStroke')}</button>
                  <button className="btn outlined s" disabled={!rec.strokes.length} onClick={() => setRec(R.clear)}><Icon name="ink_eraser" />{t('common.clear')}</button>
                  <StylusToggle />
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {writes ? (
              <div className="compare">
                <div className="compare-item">
                  <WritingCanvas zones={zones} state={rec} setState={setRec} />
                </div>
                <div className="compare-item">{answerCard}</div>
              </div>
            ) : answerCard}
            {showStrokes && <div className="card compact-card"><StrokeTrainer text={word.simplified} compact /></div>}
          </>
        )}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <button className="btn filled m block" onClick={() => { setRevealed(true); setRec(R.lock) }}><Icon name="visibility" />{t('common.reveal')}</button>
        ) : (
          <div className="btn-group">
            <button className="btn tonal m" onClick={() => onResult(false)}><Icon name="replay" />{t('training.again')}</button>
            <button className="btn filled m" onClick={() => onResult(true)}><Icon name="check" />{t('training.knew')}</button>
          </div>
        )}
        {dockExtra}
      </div>
    </div>
  )
}

/** Spoken word + character → reveal → pinyin, meaning, stroke animation and guided tracing → self-report. */
function DrillCard({ word, voiceName, onResult }: { word: TrainingWord; voiceName: string | null; onResult: (correct: boolean) => void }) {
  const [revealed, setRevealed] = useState(false)
  useEffect(() => { void speak(word.simplified, voiceName).catch(() => undefined) }, [word, voiceName])
  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <div className="prompt-hz">
            <Face face="hanzi" w={word} big voiceName={voiceName} />
            <div className="audio-row"><AudioButton text={word.simplified} voiceName={voiceName} /></div>
          </div>
        ) : (
          <>
            <div className="answer-box compact-box">
              <span className="visually-hidden" lang="zh-CN" translate="no">{word.simplified}</span>
              <StrokeLoop text={word.simplified} />
              <span className="headline-s">{toMarked(word.pinyin_canonical, ' ')}</span>
              <span className="body-l">{meaningOf(word)}</span>
              <div className="audio-row"><AudioButton text={word.simplified} voiceName={voiceName} /></div>
            </div>
            <StrokeTrainer text={word.simplified} compact guidedOnly />
          </>
        )}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <button className="btn filled m block" onClick={() => setRevealed(true)}><Icon name="visibility" />{t('common.reveal')}</button>
        ) : (
          <div className="btn-group">
            <button className="btn tonal m" onClick={() => onResult(false)}><Icon name="replay" />{t('training.again')}</button>
            <button className="btn filled m" onClick={() => onResult(true)}><Icon name="check" />{t('training.knew')}</button>
          </div>
        )}
      </div>
    </div>
  )
}

function Session({ words, theme, initial, voiceName, onExit }: { words: TrainingWord[]; theme: string | null; initial: Drill; voiceName: string | null; onExit: () => void }) {
  const [drill, setDrill] = useState(initial)
  const word = words.find((w) => w.id === drill.queue[0])
  const position = drill.total - drill.queue.length

  const answer = (correct: boolean) => {
    if (!word) return
    const at = now()
    const date = localDateOf(at).local_date
    const next = answerDrill(drill, correct)
    void db.recordTraining(word.id, 'drill', correct, at, date)
    void db.setSetting(DRILL_KEY, next.queue.length ? { date, theme, drill: next } satisfies SavedDrill : null)
    setDrill(next)
    window.scrollTo(0, 0)
  }

  if (!word) {
    const missed = words.filter((w) => drill.missed.includes(w.id))
    const restart = (ids: string[], full: boolean) => { setDrill(startDrill(ids, full)); window.scrollTo(0, 0) }
    const perfect = !missed.length && drill.full
    return (
      <main className="page no-nav screen-enter" style={{ paddingTop: 'calc(var(--safe-top) + 32px)' }}>
        <section className="hero" style={{ textAlign: 'center' }}>
          {!missed.length && <Icon name="check_circle" size={48} />}
          <h1 className="display-l emph tnum" style={{ margin: '8px 0' }}>{drill.total - missed.length} / {drill.total}</h1>
          <p className="body-l" style={{ margin: 0 }}>{missed.length ? t('training.missed', { n: missed.length }) : t('training.perfect')}</p>
        </section>
        <div className="stack" style={{ marginTop: 16 }}>
          {missed.length > 0 && <button className="btn filled m block" onClick={() => restart(missed.map((w) => w.id), false)}><Icon name="replay" />{t('training.redoMissed', { n: missed.length })}</button>}
          {!perfect && <button className={`btn ${missed.length ? 'tonal' : 'filled'} m block`} onClick={() => restart(words.map((w) => w.id), true)}><Icon name="play_arrow" />{t('training.redoAll', { n: words.length })}</button>}
          <button className={`btn ${perfect ? 'filled' : 'text'} m block`} onClick={onExit}>{t('common.back')}</button>
        </div>
        {missed.length > 0 && (
          <ul className="list entries" style={{ marginTop: 16 }}>
            {missed.map((w) => (
              <li key={w.id} className="item two entry-row">
                <span className="hz hz-m" lang="zh-CN" translate="no">{w.simplified}</span>
                <span className="grow"><span className="body-l">{toMarked(w.pinyin_canonical, ' ')}</span><span className="body-m supporting ellipsis">{meaningOf(w)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </main>
    )
  }
  return (
    <>
      <header className="topbar">
        <div className="row">
          <button className="icon-btn" aria-label={t('training.end')} onClick={onExit}><Icon name="close" /></button>
          <h1 className="title-m emph">{theme ?? t('training.title')}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{position + 1} / {drill.total}</span>
        </div>
        <div className="review-head"><Progress value={position} max={drill.total} label={t('review.progress')} /></div>
      </header>
      <main className="page no-nav review training">
        <DrillCard key={`${drill.full}-${position}-${word.id}`} word={word} voiceName={voiceName} onResult={answer} />
      </main>
    </>
  )
}
