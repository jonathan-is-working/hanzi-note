import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as db from '../../adapters/db'
import { speak } from '../../adapters/tts'
import { now } from '../../app/clock'
import { getVoiceName } from '../../app/services'
import { toMarked } from '../../domain/pinyin'
import { localDateOf } from '../../domain/reviewPolicy'
import * as R from '../../domain/strokeRecorder'
import { availableModes, MODES, pickNext, RANDOM_MODE, type Face, type Pick, type TrainingMode, type TrainingWord } from '../../domain/training'
import { meaningOf, t } from '../../i18n'
import { AudioButton } from '../components/AudioButton'
import { StrokeLoop, StrokeTrainer } from '../components/StrokeTrainer'
import { StylusToggle, WritingCanvas } from '../components/WritingCanvas'
import { countThemes, Progress, ThemeSelect, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

const modeLabel = (m: TrainingMode) => `${t(`face.${m.from}`)} → ${t(`face.${m.to}`)}`

/** Free training: unlimited, outside the SRS schedule (logs training_event only). */
export function TrainingScreen() {
  const { snap, back } = useApp()
  const [theme, setTheme] = useState<string | null>(null)
  const [mode, setMode] = useState<string>(RANDOM_MODE)
  const [running, setRunning] = useState(false)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const voice = !!snap?.voice

  const themes = useMemo(() => countThemes(snap?.entries ?? []), [snap])
  const words: TrainingWord[] = useMemo(() => (snap?.entries ?? []).filter((e) => !theme || e.theme === theme), [snap, theme])
  const modes = availableModes(words, voice)

  if (running) return <Session words={words} modeId={mode} voice={voice} voiceName={voiceName} onExit={() => setRunning(false)} />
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
        <section className="section" aria-labelledby="t-mode">
          <h2 id="t-mode" className="title-s on-variant">{t('training.mode')}</h2>
          <div className="list" role="radiogroup" aria-label={t('training.mode')}>
            <label className="item check-row">
              <input type="radio" name="mode" checked={mode === RANDOM_MODE} onChange={() => setMode(RANDOM_MODE)} />
              <span className="grow"><span className="body-l">{t('training.random')}</span><span className="body-m supporting">{t('training.randomSub')}</span></span>
            </label>
            {MODES.map((m) => {
              const ok = modes.some((x) => x.id === m.id)
              return (
                <label key={m.id} className="item check-row" style={{ opacity: ok ? 1 : 0.38 }}>
                  <input type="radio" name="mode" disabled={!ok} checked={mode === m.id} onChange={() => setMode(m.id)} />
                  <span className="grow body-l">{modeLabel(m)}</span>
                </label>
              )
            })}
          </div>
        </section>
        <div className="sticky-actions">
          <button className="btn filled m block" disabled={!words.length} onClick={() => { void getVoiceName().then(setVoiceName); setRunning(true) }}>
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
 * Shared by free training and by the retry after Again in review (no SRS side effect).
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

function Session({ words, modeId, voice, voiceName, onExit }: { words: TrainingWord[]; modeId: string; voice: boolean; voiceName: string | null; onExit: () => void }) {
  const recent = useRef<string[]>([])
  const misses = useRef(new Map<string, number>())
  const first = useRef<Pick | null>(pickNext(words, modeId, voice, [], misses.current))
  const [card, setCard] = useState<Pick | null>(first.current)
  const [score, setScore] = useState({ done: 0, ok: 0 })

  if (!card) return <><TopBar title={t('training.title')} onBack={onExit} /><main className="page no-nav"><p className="empty body-m">{t('training.noFit')}</p></main></>
  const { word, mode } = card

  const answer = (correct: boolean) => {
    const at = now()
    void db.recordTraining(word.id, mode.id, correct, at, localDateOf(at).local_date)
    if (!correct) misses.current.set(word.id, (misses.current.get(word.id) ?? 0) + 1)
    recent.current.push(word.id)
    setScore((s) => ({ done: s.done + 1, ok: s.ok + (correct ? 1 : 0) }))
    setCard(pickNext(words, modeId, voice, recent.current, misses.current))
    window.scrollTo(0, 0)
  }

  return (
    <>
      <header className="topbar">
        <div className="row">
          <button className="icon-btn" aria-label={t('training.end')} onClick={onExit}><Icon name="close" /></button>
          <h1 className="title-m emph">{modeLabel(mode)}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{score.ok} / {score.done}</span>
        </div>
        <div className="review-head"><Progress value={score.ok} max={Math.max(score.done, 1)} label={t('training.success')} /></div>
      </header>
      <main className="page no-nav review training">
        <PracticeCard key={`${score.done}-${word.id}`} word={word} from={mode.from} to={mode.to} voiceName={voiceName} onResult={answer} />
      </main>
    </>
  )
}
