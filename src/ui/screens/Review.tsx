import { useEffect, useRef, useState } from 'react'
import * as db from '../../adapters/db'
import { speak } from '../../adapters/tts'
import { getVoiceName, grade, homophones, loadSnapshot, type Snapshot } from '../../app/services'
import type { EntryRevisionRow } from '../../domain/backup'
import { toMarked } from '../../domain/pinyin'
import { allowedGrades, type Grade, type QueueItem, type Skill } from '../../domain/reviewPolicy'
import * as R from '../../domain/strokeRecorder'
import { AudioButton } from '../components/AudioButton'
import { GradeBar } from '../components/GradeBar'
import { StrokeTrainer } from '../components/StrokeTrainer'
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
  committed: boolean
  onStarted: () => void
  onGrade: (o: Outcome) => void
  onNext: () => void
}

/** FR-SESSION-01/02: queue frozen at start, each grade persisted immediately. */
export function ReviewScreen() {
  const { back, reload } = useApp()
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [voiceName, setVoiceName] = useState<string | null>(null)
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

  useEffect(() => { void loadSnapshot().then(setSnap); void getVoiceName().then(setVoiceName) }, [])
  const isDone = snap !== null && i >= snap.queue.length
  useEffect(() => { if (isDone) void reload() }, [isDone, reload])

  if (!snap) return <main className="page no-nav" aria-busy="true"><p className="body-m on-variant" style={{ paddingTop: 'calc(var(--safe-top) + 24px)' }}>{t('review.preparing')}</p></main>
  const queue = snap.queue
  const item = queue[i]
  const entry = item && snap.entries.find((e) => e.id === item.entry_revision_id)

  const next = () => { setI((n) => n + 1); setCommitted(false); setLastGrade(null); setStarted(false); setError(null); eventId.current = crypto.randomUUID(); pending.current = null; window.scrollTo(0, 0) }

  const commit = async (o: Outcome) => {
    if (!entry || !item || busy) return
    pending.current = o
    setBusy(true); setError(null)
    try {
      await grade({ eventId: eventId.current, sessionId: sessionId.current, entry, skill: item.skill, ...o })
      setResults((r) => [...r, o.grade]); setCommitted(true); setLastGrade(o.grade)
      // After Again: free retry on the same card (no SRS side effect).
      if (item.skill !== 'writing' && o.grade !== 'again') next()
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
    const by = (g: Grade) => results.filter((r) => r === g).length
    return (
      <main className="page no-nav screen-enter" style={{ paddingTop: 'calc(var(--safe-top) + 32px)' }}>
        <section className="hero" style={{ textAlign: 'center' }}>
          <Icon name="check_circle" size={48} />
          <h1 className="headline-m emph" style={{ margin: '8px 0' }}>{t('review.done')}</h1>
          <p className="body-l" style={{ margin: 0 }}>{t('review.summary', { n: results.length, again: by('again'), hard: by('hard'), good: by('good'), easy: by('easy') })}</p>
        </section>
        <button className="btn filled m block" style={{ marginTop: 16 }} onClick={() => void quit(false)}>{t('common.back')}</button>
      </main>
    )
  }
  if (!entry || !item) return <main className="page no-nav"><p className="error-box body-m">{t('review.notFound')}</p></main>

  const props: ExerciseProps = { entry, item, snap, voiceName, busy, committed, onStarted: () => setStarted(true), onGrade: (o) => void commit(o), onNext: next }
  return (
    <>
      <header className="topbar">
        <div className="row">
          <button className="icon-btn" aria-label={t('review.quit')} onClick={() => (started && !committed ? setQuitAsk(true) : void quit(false))}><Icon name="close" /></button>
          <h1 className="title-m emph">{t(SKILL_KEY[item.skill])}{item.kind === 'new' ? t('review.new') : ''}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{i + 1} / {queue.length}</span>
        </div>
        <div className="review-head"><Progress value={i} max={queue.length} label={t('review.progress')} /></div>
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
  // Meaning in the interface language first; the other one only as a fallback.
  return <span className="body-l" style={{ maxWidth: '40ch' }}>{meaningOf(e, true)}</span>
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check-row body-l"><input type="checkbox" name={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
}

/** FR-REV-01: form → meaning + reading, reveal then self-report. */
function ReadingExercise({ entry, snap, voiceName, busy, onStarted, onGrade }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [early, setEarly] = useState(false)
  const [meaningOk, setMeaningOk] = useState(false)
  const [readingOk, setReadingOk] = useState(false)
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <div className="prompt-hz hz-hero" lang="zh-CN" translate="no" style={{ fontSize: [...entry.simplified].length <= 2 ? 96 : 64 }}>{entry.simplified}</div>
        ) : (
          <>
            <div className="answer-box">
              <span className="hz-l" lang="zh-CN" translate="no">{entry.simplified}</span>
              <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
              <Meaning e={entry} />
              <div className="audio-row"><AudioButton text={entry.simplified} voiceName={voiceName} status={snap.audio.get(entry.id) ?? 'unverified'} /></div>
            </div>
            {!early && (
              <div className="card check-card">
                <Check label={t('review.checkMeaning')} checked={meaningOk} onChange={setMeaningOk} />
                <Check label={t('review.checkReading')} checked={readingOk} onChange={setReadingOk} />
              </div>
            )}
          </>
        )}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <div className="btn-group">
            <button className="btn outlined m" onClick={() => reveal(true)}>{t('review.dontKnow')}</button>
            <button className="btn filled m" onClick={() => reveal(false)}><Icon name="visibility" />{t('common.reveal')}</button>
          </div>
        ) : (
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'reading', solutionRevealedEarly: early, recallCorrect: meaningOk && readingOk })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: 'reading_recall' })} />
        )}
      </div>
    </div>
  )
}

/** FR-REV-02: audio only, no text before reveal; homophones explicitly accepted. */
function ListeningExercise({ entry, snap, voiceName, busy, onStarted, onGrade, onNext }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [early, setEarly] = useState(false)
  const [ok, setOk] = useState(false)
  const [audioErr, setAudioErr] = useState<string | null>(null)
  const verified = snap.audio.get(entry.id) === 'verified'
  const homos = homophones(snap.entries, entry)
  // A voice advertised as offline may lack its data → fails without network.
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
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <div className="exercise-body">
        {!revealed ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}>
            <button className="btn tonal l" onClick={play}><Icon name="volume_up" />{t('review.replay')}</button>
          </div>
        ) : (
          <>
            <div className="answer-box">
              <span className="hz-l" lang="zh-CN" translate="no">{entry.simplified}</span>
              <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
              <Meaning e={entry} />
              {homos.length > 0 && <p className="body-s on-variant" style={{ margin: '4px 0 0' }}>{t('review.homophones', { list: homos.map((h) => `${h.simplified} (${meaningOf(h) ?? '?'})`).join('; ') })}</p>}
              <div className="audio-row"><button className="btn tonal s" onClick={play}><Icon name="volume_up" />{t('review.replay')}</button></div>
            </div>
            {!early && <div className="card check-card"><Check label={t(homos.length ? 'review.checkListeningHomo' : 'review.checkListening')} checked={ok} onChange={setOk} /></div>}
          </>
        )}
        {audioErr && <p className="error-box body-m" role="alert" style={{ margin: 0 }}>{audioErr}</p>}
      </div>
      <div className="session-dock">
        {!revealed ? (
          <div className="btn-group">
            <button className="btn outlined m" onClick={() => reveal(true)}>{t('review.didntGetIt')}</button>
            <button className="btn filled m" onClick={() => reveal(false)}><Icon name="visibility" />{t('common.reveal')}</button>
          </div>
        ) : (
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'listening', solutionRevealedEarly: early, recallCorrect: ok })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: 'listening_recall' })} />
        )}
      </div>
    </div>
  )
}

/**
 * FR-WRITE-01/02/03: pinyin + meaning, no hanzi or hint; "Done" freezes the drawing;
 * answer shown next to it; grid; guided practice only AFTER grading.
 */
function WritingExercise({ entry, busy, committed, onStarted, onGrade, onNext }: ExerciseProps) {
  const zones = Math.max(1, [...entry.simplified].length)
  const [rec, setRec] = useState(R.emptyRecorder)
  const [early, setEarly] = useState(false)
  const [crit, setCrit] = useState({ allPresent: false, shapeOk: false, noHint: true, orderOk: false })
  const [train, setTrain] = useState(false)
  const set = (k: keyof typeof crit) => (v: boolean) => setCrit((c) => ({ ...c, [k]: v }))
  useEffect(() => { if (rec.strokes.length) onStarted() }, [rec.strokes.length]) // eslint-disable-line react-hooks/exhaustive-deps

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
              <div className="target" lang="zh-CN" translate="no">{entry.simplified}</div>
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
        {rec.locked && !committed && !early && (
          <div className="card check-card check-grid">
            <Check label={t('review.critAll')} checked={crit.allPresent} onChange={set('allPresent')} />
            <Check label={t('review.critShape')} checked={crit.shapeOk} onChange={set('shapeOk')} />
            <Check label={t('review.critNoHint')} checked={crit.noHint} onChange={set('noHint')} />
            <Check label={t('review.critOrder')} checked={crit.orderOk} onChange={set('orderOk')} />
          </div>
        )}
        {committed && (
          <>
            <p className="body-m on-variant" style={{ margin: 0, textAlign: 'center' }}>{t('review.saved')}</p>
            {train ? <div className="card compact-card"><StrokeTrainer text={entry.simplified} compact onPracticeComplete={(ch, m) => void db.recordPractice(entry.id, ch, m)} /></div>
              : <button className="btn tonal s" style={{ alignSelf: 'center' }} onClick={() => setTrain(true)}><Icon name="gesture" />{t('review.practiceStrokes')}</button>}
          </>
        )}
      </div>
      <div className="session-dock">
        {!rec.locked ? (
          <div className="btn-group">
            <button className="btn text s" onClick={() => { setEarly(true); setRec(R.lock); onStarted() }}>{t('review.showAnswer')}</button>
            <button className="btn filled m" disabled={!rec.strokes.length} onClick={() => setRec(R.lock)}><Icon name="check" />{t('review.finished')}</button>
          </div>
        ) : !committed ? (
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'writing', solutionRevealedEarly: early, writing: crit })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: crit.orderOk ? 'writing_free_recall_order_self_checked' : 'writing_free_recall' })} />
        ) : (
          <button className="btn filled m block" onClick={onNext}>{t('common.next')}</button>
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
