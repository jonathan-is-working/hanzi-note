import { useEffect, useRef, useState } from 'react'
import * as db from '../../adapters/db'
import { speak } from '../../adapters/tts'
import { getVoiceName, grade, homophones, loadSnapshot, type Snapshot } from '../../app/services'
import type { EntryRevisionRow } from '../../domain/backup'
import { toMarked } from '../../domain/pinyin'
import { type Grade, type QueueItem, type Skill } from '../../domain/reviewPolicy'
import { isGood, requeue } from '../../domain/mastery'
import * as R from '../../domain/strokeRecorder'
import { AudioButton } from '../components/AudioButton'
import { GradeBar } from '../components/GradeBar'
import { StrokeLoop } from '../components/StrokeTrainer'
import { StylusToggle, WritingCanvas } from '../components/WritingCanvas'
import { Dialog, Progress } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'
import { PracticeCard } from './Training'
import { now } from '../../app/clock'
import { localDateOf } from '../../domain/reviewPolicy'
import { meaningOf, t } from '../../i18n'

const SKILL_KEY: Record<Skill, string> = { reading: 'skill.reading', writing: 'skill.writingLong', listening: 'skill.listening' }

interface Outcome { grade: Grade; solutionRevealedEarly: boolean; autonomyDeclared: boolean; exerciseType: string }
interface ExerciseProps {
  entry: EntryRevisionRow
  item: QueueItem
  snap: Snapshot
  voiceName: string | null
  busy: boolean
  onStarted: () => void
  onGrade: (o: Outcome) => void
  onNext: () => void
}

/** Sessions can be chained without limit; each one starts from a fresh queue. */
export function ReviewScreen() {
  const [n, setN] = useState(0)
  return <ReviewSession key={n} onMore={() => { window.scrollTo(0, 0); setN(n + 1) }} />
}

/** FR-SESSION-01/02: queue frozen at start, each grade persisted immediately. */
function ReviewSession({ onMore }: { onMore: () => void }) {
  const { back, reload, route, snap: current } = useApp()
  const weakOnly = route.name === 'review' && !!route.weakOnly
  const mode = (route.name === 'review' && route.mode) || 'mix'
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [total, setTotal] = useState(0)
  const [fresh, setFresh] = useState<Snapshot | null>(null)
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const [committed, setCommitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const [quitAsk, setQuitAsk] = useState(false)
  const [results, setResults] = useState<Grade[]>([])
  const [lastGrade, setLastGrade] = useState<Grade | null>(null)
  const sessionId = useRef(crypto.randomUUID())
  const eventId = useRef(crypto.randomUUID())
  const pending = useRef<Outcome | null>(null)

  useEffect(() => { void loadSnapshot().then((s) => { const q = weakOnly ? s.weakQueue : s.queues[mode]; setQueue(q); setTotal(q.length); setSnap(s) }); void getVoiceName().then(setVoiceName) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const isDone = snap !== null && i >= queue.length
  useEffect(() => { if (isDone) void reload().then(setFresh) }, [isDone, reload])

  if (!snap) return <main className="page no-nav" aria-busy="true"><p className="body-m on-variant" style={{ paddingTop: 'calc(var(--safe-top) + 24px)' }}>{t('review.preparing')}</p></main>
  const item = queue[i]
  const entry = item && snap.entries.find((e) => e.id === item.entry_revision_id)

  // Every card of the session has to end on Good (or Easy).
  const done = results.filter(isGood).length

  const next = () => { setI((n) => n + 1); setCommitted(false); setLastGrade(null); setStarted(false); setError(null); eventId.current = crypto.randomUUID(); pending.current = null; window.scrollTo(0, 0) }

  const commit = async (o: Outcome) => {
    if (!entry || !item || busy) return
    pending.current = o
    setBusy(true); setError(null)
    try {
      await grade({ eventId: eventId.current, sessionId: sessionId.current, entry, skill: item.skill, ...o })
      setResults((r) => [...r, o.grade]); setCommitted(true); setLastGrade(o.grade)
      // Not Good yet: the card comes back later in this session.
      if (!isGood(o.grade)) setQueue((q) => requeue(q, i, { ...item, kind: 'weak' }))
      // After Again: free retry on the same card (no SRS side effect).
      if (o.grade !== 'again') next()
    } catch (e) {
      setError(t('review.saveFailed', { error: String((e as Error).message ?? e) }))
    } finally { setBusy(false) }
  }

  const quit = async (asAgain: boolean) => {
    setQuitAsk(false)
    if (asAgain && entry && item && !committed) await commit({ grade: 'again', solutionRevealedEarly: true, autonomyDeclared: false, exerciseType: `${item.skill}_abandoned` })
    await reload(); back()
  }

  if (isDone) {
    const mastery = (fresh ?? current ?? snap).mastery
    const words = mastery.good + mastery.unseen + mastery.hard.length
    const more = fresh !== null && (weakOnly ? fresh.weakQueue : fresh.queues[mode]).length > 0
    const by = (g: Grade) => results.filter((r) => r === g).length
    return (
      <main className="page no-nav screen-enter" style={{ paddingTop: 'calc(var(--safe-top) + 32px)' }}>
        <section className="hero" style={{ textAlign: 'center' }}>
          <Icon name="check_circle" size={48} />
          <h1 className="headline-m emph" style={{ margin: '8px 0' }}>{t('review.done')}</h1>
          <p className="body-l" style={{ margin: 0 }}>{t('review.summary', { n: results.length, again: by('again'), hard: by('hard'), good: by('good'), easy: by('easy') })}</p>
          {fresh && <p className="title-m emph tnum" style={{ margin: '12px 0 0' }}>{t('mastery.goodCount', { good: mastery.good, n: words })}</p>}
        </section>
        <div className="stack" style={{ marginTop: 16 }}>
          {more && <button className="btn filled m block" onClick={onMore}><Icon name="play_arrow" />{t('review.continue')}</button>}
          <button className="btn tonal m block" onClick={() => void quit(false)}>{t('common.back')}</button>
        </div>
      </main>
    )
  }
  if (!entry || !item) return <main className="page no-nav"><p className="error-box body-m">{t('review.notFound')}</p></main>

  const props: ExerciseProps = { entry, item, snap, voiceName, busy, onStarted: () => setStarted(true), onGrade: (o) => void commit(o), onNext: next }
  return (
    <>
      <header className="topbar">
        <div className="row">
          <button className="icon-btn" aria-label={t('review.quit')} onClick={() => (started && !committed ? setQuitAsk(true) : void quit(false))}><Icon name="close" /></button>
          <h1 className="title-m emph">{t(SKILL_KEY[item.skill])}{item.kind === 'new' ? t('review.new') : ''}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{done} / {total}</span>
        </div>
        <div className="review-head"><Progress value={done} max={total} label={t('review.progress')} /></div>
      </header>
      <main className="page no-nav review">
        {error && <div className="error-box body-m" role="alert" style={{ marginBottom: 12 }}>{error} <button className="btn text s" onClick={() => pending.current && void commit(pending.current)}>{t('common.retry')}</button></div>}
        {committed && lastGrade === 'again' ? <RetryPanel key={`r${i}`} entry={entry} skill={item.skill} voice={!!snap.voice} voiceName={voiceName} onNext={next} /> : <>
          {item.skill === 'reading' && <ReadingExercise key={i} {...props} />}
          {item.skill === 'listening' && <ListeningExercise key={i} {...props} />}
          {item.skill === 'writing' && <WritingExercise key={i} {...props} />}
        </>}
      </main>
      <Dialog open={quitAsk} onClose={() => setQuitAsk(false)} icon="help" title={t('review.quitTitle')}
        actions={<>
          <button className="btn text s" onClick={() => setQuitAsk(false)}>{t('review.continue')}</button>
          <button className="btn text s" onClick={() => void quit(false)}>{t('review.quitNoGrade')}</button>
          <button className="btn danger-text s" onClick={() => void quit(true)}>{t('review.quitAgain')}</button>
        </>}>
        {t('review.quitBody')}
      </Dialog>
    </>
  )
}

function Meaning({ e }: { e: EntryRevisionRow }) {
  return <span className="body-l" style={{ maxWidth: '40ch' }}>{meaningOf(e, true)}</span>
}

/** Form → meaning + reading, reveal then direct 4-label FSRS grade. */
function ReadingExercise({ entry, snap, voiceName, busy, onStarted, onGrade }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const reveal = () => { setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <div className="prompt-hz hz-hero" lang="zh-CN" translate="no" style={{ fontSize: [...entry.simplified].length <= 2 ? 96 : 64 }}>{entry.simplified}</div>
        ) : (
          <div className="answer-box">
            <span className="visually-hidden" lang="zh-CN" translate="no">{entry.simplified}</span>
            <StrokeLoop text={entry.simplified} />
            <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
            <Meaning e={entry} />
            <div className="audio-row"><AudioButton text={entry.simplified} voiceName={voiceName} status={snap.audio.get(entry.id) ?? 'unverified'} /></div>
          </div>
        )}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <button className="btn filled m block" onClick={reveal}><Icon name="visibility" />{t('common.reveal')}</button>
        ) : (
          <GradeBar busy={busy} onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: false, autonomyDeclared: g !== 'again', exerciseType: 'reading_recall' })} />
        )}
      </div>
    </div>
  )
}

/** Audio only, reveal then direct 4-label FSRS grade; homophones listed. */
function ListeningExercise({ entry, snap, voiceName, busy, onStarted, onGrade, onNext }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [audioErr, setAudioErr] = useState<string | null>(null)
  const verified = snap.audio.get(entry.id) === 'verified'
  const homos = homophones(snap.entries, entry)
  const play = () => { speak(entry.simplified, voiceName).then(() => setAudioErr(null), () => setAudioErr(t('review.audioError'))) }
  useEffect(() => { if (verified) play() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!verified) return (
    <div className="exercise">
      <div className="exercise-body">
        <p className="note body-m"><Icon name="hearing" size={20} />{t('review.noVoice')}</p>
      </div>
      <div className="session-dock">
        <button className="btn tonal m block" onClick={onNext}><Icon name="skip_next" />{t('review.skip')}</button>
      </div>
    </div>
  )
  const reveal = () => { setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}>
            <button className="btn tonal l" onClick={play}><Icon name="volume_up" />{t('review.replay')}</button>
          </div>
        ) : (
          <div className="answer-box">
            <span className="visually-hidden" lang="zh-CN" translate="no">{entry.simplified}</span>
            <StrokeLoop text={entry.simplified} />
            <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
            <Meaning e={entry} />
            {homos.length > 0 && <p className="body-s on-variant" style={{ margin: '4px 0 0' }}>{t('review.homophones', { list: homos.map((h) => `${h.simplified} (${meaningOf(h) ?? '?'})`).join('; ') })}</p>}
            <div className="audio-row"><button className="btn tonal s" onClick={play}><Icon name="volume_up" />{t('review.replay')}</button></div>
          </div>
        )}
        {audioErr && <p className="error-box body-m" role="alert" style={{ margin: 0 }}>{audioErr}</p>}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <button className="btn filled m block" onClick={reveal}><Icon name="visibility" />{t('common.reveal')}</button>
        ) : (
          <GradeBar busy={busy} onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: false, autonomyDeclared: g !== 'again', exerciseType: 'listening_recall' })} />
        )}
      </div>
    </div>
  )
}

/** Pinyin + meaning → free-hand drawing → reveal with looping stroke animation → direct 4-label FSRS grade. */
function WritingExercise({ entry, busy, onStarted, onGrade }: ExerciseProps) {
  const zones = Math.max(1, [...entry.simplified].length)
  const [rec, setRec] = useState(R.emptyRecorder)
  useEffect(() => { if (rec.strokes.length) onStarted() }, [rec.strokes.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const reveal = () => { setRec(R.lock); onStarted() }

  return (
    <div className="exercise">
      <div className="exercise-body">
        <div className="prompt-card answer-box compact-box">
          <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
          <Meaning e={entry} />
          {zones > 1 && <span className="body-s on-variant">{t('review.chars', { n: zones })}</span>}
        </div>
        <div className={rec.locked ? 'compare' : ''}>
          <div className="compare-item">
            <WritingCanvas zones={zones} state={rec} setState={setRec} />
            {rec.locked && <p className="caption body-s" style={{ margin: '4px 0 0' }}>{t('review.yourAnswer')}</p>}
          </div>
          {rec.locked && (
            <div className="compare-item">
              <div className="answer-box compact-box">
                <span className="visually-hidden" lang="zh-CN" translate="no">{entry.simplified}</span>
                <StrokeLoop text={entry.simplified} />
              </div>
              <p className="caption body-s" style={{ margin: '4px 0 0' }}>{t('review.expected')}</p>
            </div>
          )}
        </div>
        {!rec.locked && (
          <div className="canvas-tools">
            <button className="btn outlined s" onClick={() => setRec(R.undo)} disabled={!rec.strokes.length}><Icon name="undo" />{t('review.undoStroke')}</button>
            <button className="btn outlined s" onClick={() => setRec(R.clear)} disabled={!rec.strokes.length}><Icon name="ink_eraser" />{t('common.clear')}</button>
            <StylusToggle />
          </div>
        )}
      </div>
      <div className="session-dock">
        {!rec.locked ? (
          <button className="btn filled m block" onClick={reveal}><Icon name="visibility" />{t('common.reveal')}</button>
        ) : (
          <GradeBar busy={busy} onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: rec.strokes.length === 0, autonomyDeclared: g !== 'again', exerciseType: 'writing_free_recall' })} />
        )}
      </div>
    </div>
  )
}

/** Unlimited retry on the missed card until it sticks. Logs training_event only. */
function RetryPanel({ entry, skill, voice, voiceName, onNext }: { entry: EntryRevisionRow; skill: Skill; voice: boolean; voiceName: string | null; onNext: () => void }) {
  const [tries, setTries] = useState({ n: 0, ok: 0 })
  const from = skill === 'reading' ? 'hanzi' : skill === 'writing' ? 'pinyin' : voice ? 'audio' : 'hanzi'
  const to = skill === 'writing' ? 'hanzi' : skill === 'reading' ? 'pinyin' : 'sens'
  const result = (correct: boolean) => {
    const at = now()
    void db.recordTraining(entry.id, `retry-${skill}`, correct, at, localDateOf(at).local_date)
    setTries((t) => ({ n: t.n + 1, ok: t.ok + (correct ? 1 : 0) })); window.scrollTo(0, 0)
  }
  return (
    <div className="exercise">
      <p className="body-m on-variant" style={{ margin: '4px 0 0', textAlign: 'center' }}>{tries.n === 0 ? t('review.retryStart') : t('review.retryScore', { ok: tries.ok, n: tries.n })}</p>
      <PracticeCard
        key={tries.n}
        word={entry}
        from={from}
        to={to}
        voiceName={voiceName}
        onResult={result}
        dockExtra={<button className="btn outlined s block" onClick={onNext}><Icon name="skip_next" />{t('common.next')}</button>}
      />
    </div>
  )
}
