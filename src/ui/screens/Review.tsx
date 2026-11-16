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
import { WritingCanvas } from '../components/WritingCanvas'
import { Dialog, Progress } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'
import { PracticeCard } from './Training'
import { now } from '../../app/clock'
import { localDateOf } from '../../domain/reviewPolicy'

const SKILL_FR: Record<Skill, string> = { reading: 'Lecture', writing: 'Écriture de mémoire', listening: 'Écoute' }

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

/** FR-SESSION-01/02 : file figée au départ, chaque note persistée immédiatement. */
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

  if (!snap) return <main className="page no-nav" aria-busy="true"><p className="body-m on-variant" style={{ paddingTop: 'calc(var(--safe-top) + 24px)' }}>Préparation de la séance…</p></main>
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
      // Après « Again » : réentraînement libre sur la même carte (sans effet sur le SRS).
      if (item.skill !== 'writing' && o.grade !== 'again') next()
    } catch (e) {
      setError(`La note n’a pas pu être enregistrée : ${String((e as Error).message ?? e)}`)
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
          <h1 className="headline-m emph" style={{ margin: '8px 0' }}>Séance terminée</h1>
          <p className="body-l" style={{ margin: 0 }}>{results.length} épreuve(s) · {by('again')} Again · {by('hard')} Hard · {by('good')} Good · {by('easy')} Easy</p>
        </section>
        <button className="btn filled m block" style={{ marginTop: 16 }} onClick={() => void quit(false)}>Retour</button>
      </main>
    )
  }
  if (!entry || !item) return <main className="page no-nav"><p className="error-box body-m">Entrée introuvable.</p></main>

  const props: ExerciseProps = { entry, item, snap, voiceName, busy, committed, onStarted: () => setStarted(true), onGrade: (o) => void commit(o), onNext: next }
  return (
    <>
      <header className="topbar">
        <div className="row">
          <button className="icon-btn" aria-label="Quitter la séance" onClick={() => (started && !committed ? setQuitAsk(true) : void quit(false))}><Icon name="close" /></button>
          <h1 className="title-m emph">{SKILL_FR[item.skill]}{item.kind === 'new' ? ' · nouveau' : ''}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{i + 1} / {queue.length}</span>
        </div>
        <div className="review-head"><Progress value={i} max={queue.length} label="Progression de la séance" /></div>
      </header>
      <main className="page no-nav review">
        {error && <div className="error-box body-m" role="alert" style={{ marginBottom: 12 }}>{error} <button className="btn text s" onClick={() => pending.current && void commit(pending.current)}>Réessayer</button></div>}
        {committed && lastGrade === 'again' ? <RetryPanel key={`r${i}`} entry={entry} skill={item.skill} voice={!!snap.voice} voiceName={voiceName} onNext={next} /> : <>
          {item.skill === 'reading' && <ReadingExercise key={i} {...props} />}
          {item.skill === 'listening' && <ListeningExercise key={i} {...props} />}
          {item.skill === 'writing' && <WritingExercise key={i} {...props} />}
        </>}
      </main>
      <Dialog open={quitAsk} onClose={() => setQuitAsk(false)} icon="help" title="Quitter la séance ?"
        actions={<>
          <button className="btn text s" onClick={() => setQuitAsk(false)}>Continuer</button>
          <button className="btn text s" onClick={() => void quit(false)}>Quitter sans noter</button>
          <button className="btn danger-text s" onClick={() => void quit(true)}>Noter Again et quitter</button>
        </>}>
        Cette épreuve est commencée. Vous pouvez la noter « Again » ou quitter sans rien enregistrer pour elle.
      </Dialog>
    </>
  )
}

function Meaning({ e }: { e: EntryRevisionRow }) {
  // Sens français prioritaire ; l'anglais n'apparaît qu'en secours (lisibilité de la révélation).
  return <span className="body-l" style={{ maxWidth: '40ch' }}>{e.meaning_fr ?? <>EN : {e.meaning_en}</>}</span>
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="check-row body-l"><input type="checkbox" name={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
}

/** FR-REV-01 : forme → sens + lecture, révélation puis déclaration. */
function ReadingExercise({ entry, snap, voiceName, busy, onStarted, onGrade }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [early, setEarly] = useState(false)
  const [meaningOk, setMeaningOk] = useState(false)
  const [readingOk, setReadingOk] = useState(false)
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise stack">
      <div className="prompt-hz hz-hero" lang="zh-CN" translate="no" style={{ fontSize: [...entry.simplified].length <= 2 ? 96 : 64 }}>{entry.simplified}</div>
      {!revealed ? (
        <div className="reveal-actions">
          <button className="btn filled m" onClick={() => reveal(false)}><Icon name="visibility" />Révéler</button>
          <button className="btn outlined m" onClick={() => reveal(true)}>Je ne sais pas</button>
        </div>
      ) : (
        <>
          <div className="answer-box">
            <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
            <Meaning e={entry} />
            <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 8 }}><AudioButton text={entry.simplified} voiceName={voiceName} status={snap.audio.get(entry.id) ?? 'unverified'} /></div>
          </div>
          {!early && (
            <div className="card" style={{ padding: 4 }}>
              <Check label="J’avais le bon sens (pas seulement « je reconnais le mot »)" checked={meaningOk} onChange={setMeaningOk} />
              <Check label="J’avais la bonne lecture, tons compris" checked={readingOk} onChange={setReadingOk} />
            </div>
          )}
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'reading', solutionRevealedEarly: early, recallCorrect: meaningOk && readingOk })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: 'reading_recall' })} />
        </>
      )}
    </div>
  )
}

/** FR-REV-02 : audio vérifié seulement, aucun texte avant révélation ; homophones acceptés explicitement. */
function ListeningExercise({ entry, snap, voiceName, busy, onStarted, onGrade, onNext }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [early, setEarly] = useState(false)
  const [ok, setOk] = useState(false)
  const [audioErr, setAudioErr] = useState<string | null>(null)
  const verified = snap.audio.get(entry.id) === 'verified'
  const homos = homophones(snap.entries, entry)
  // Constat : une voix annoncée « hors ligne » peut ne pas avoir ses données installées → échec sans réseau.
  const play = () => { speak(entry.simplified, voiceName).then(() => setAudioErr(null), () => setAudioErr('Lecture impossible : installez la voix chinoise hors ligne (Réglages Android › Synthèse vocale).')) }
  useEffect(() => { if (verified) play() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!verified) return (
    <div className="exercise stack">
      <p className="note body-m"><Icon name="hearing" size={20} />Aucune voix chinoise disponible.</p>
      <button className="btn tonal m" onClick={onNext}><Icon name="skip_next" />Passer</button>
    </div>
  )
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise stack">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '32px 0' }}>
        <button className="btn tonal l" onClick={play} aria-label="Réécouter"><Icon name="volume_up" />Réécouter</button>
      </div>
      {audioErr && <p className="error-box body-m" role="alert" style={{ margin: 0 }}>{audioErr}</p>}
      {!revealed ? (
        <div className="reveal-actions">
          <button className="btn filled m" onClick={() => reveal(false)}><Icon name="visibility" />Révéler</button>
          <button className="btn outlined m" onClick={() => reveal(true)}>Je n’ai pas compris</button>
        </div>
      ) : (
        <>
          <div className="answer-box">
            <span className="hz-l" lang="zh-CN" translate="no">{entry.simplified}</span>
            <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
            <Meaning e={entry} />
            {homos.length > 0 && <p className="body-s on-variant" style={{ margin: '8px 0 0' }}>Homophones également acceptés : {homos.map((h) => `${h.simplified} (${h.meaning_fr ?? h.meaning_en ?? '?'})`).join(' ; ')}</p>}
          </div>
          {!early && <div className="card" style={{ padding: 4 }}><Check label={`J’ai identifié le mot${homos.length ? ' (ou un homophone listé)' : ''} et son sens`} checked={ok} onChange={setOk} /></div>}
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'listening', solutionRevealedEarly: early, recallCorrect: ok })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: 'listening_recall' })} />
        </>
      )}
    </div>
  )
}

/**
 * FR-WRITE-01/02/03 : pinyin + sens, aucun hanzi ni aide ; « J'ai terminé » fige ;
 * réponse affichée à côté du dessin figé ; grille ; entraînement guidé APRÈS la note seulement.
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
    <div className="exercise stack">
      <div className="prompt-card answer-box">
        <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
        <Meaning e={entry} />
      </div>
      {zones > 1 && <p className="body-s on-variant" style={{ margin: 0, textAlign: 'center' }}>{zones} caractères</p>}
      <div className={rec.locked ? 'compare' : ''}>
        <div><WritingCanvas zones={zones} state={rec} setState={setRec} />{rec.locked && <p className="caption body-s" style={{ margin: '4px 0 0' }}>Votre réponse (figée)</p>}</div>
        {rec.locked && <div><div className="target" lang="zh-CN" translate="no">{entry.simplified}</div><p className="caption body-s" style={{ margin: '4px 0 0' }}>Réponse attendue</p></div>}
      </div>
      {!rec.locked ? (
        <>
          <div className="btn-group">
            <button className="btn outlined s" onClick={() => setRec(R.undo)} disabled={!rec.strokes.length}><Icon name="undo" />Trait</button>
            <button className="btn outlined s" onClick={() => setRec(R.clear)} disabled={!rec.strokes.length}><Icon name="ink_eraser" />Effacer</button>
          </div>
          <div className="reveal-actions">
            <button className="btn filled m" disabled={!rec.strokes.length} onClick={() => setRec(R.lock)}><Icon name="check" />J’ai terminé</button>
            <button className="btn text s" onClick={() => { setEarly(true); setRec(R.lock); onStarted() }}>Voir la réponse (= Again)</button>
          </div>
        </>
      ) : !committed ? (
        <>
          {!early && (
            <div className="card" style={{ padding: 4 }}>
              <Check label="Tous les caractères sont présents" checked={crit.allPresent} onChange={set('allPresent')} />
              <Check label="Forme globale correcte" checked={crit.shapeOk} onChange={set('shapeOk')} />
              <Check label="Aucun indice utilisé" checked={crit.noHint} onChange={set('noHint')} />
              <Check label="Ordre des traits jugé correct (si je sais l’évaluer)" checked={crit.orderOk} onChange={set('orderOk')} />
            </div>
          )}
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'writing', solutionRevealedEarly: early, writing: crit })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: crit.orderOk ? 'writing_free_recall_order_self_checked' : 'writing_free_recall' })} />
        </>
      ) : (
        <div className="stack">
          <p className="body-m on-variant" style={{ margin: 0, textAlign: 'center' }}>Note enregistrée</p>
          {train ? <div className="card"><StrokeTrainer text={entry.simplified} onPracticeComplete={(ch, m) => void db.recordPractice(entry.id, ch, m)} /></div>
            : <button className="btn tonal m" onClick={() => setTrain(true)}><Icon name="gesture" />S’entraîner au tracé</button>}
          <button className="btn filled m" onClick={onNext}>Suivant</button>
        </div>
      )}
    </div>
  )
}

/** Réentraînement illimité sur la carte ratée, jusqu'à ce que « ça rentre ». Journal training_event seulement. */
function RetryPanel({ entry, skill, voice, voiceName, onNext }: { entry: EntryRevisionRow; skill: Skill; voice: boolean; voiceName: string | null; onNext: () => void }) {
  const [tries, setTries] = useState({ n: 0, ok: 0 })
  const [strokes, setStrokes] = useState(false)
  const from = skill === 'reading' ? 'hanzi' : skill === 'writing' ? 'pinyin' : voice ? 'audio' : 'hanzi'
  const to = skill === 'writing' ? 'hanzi' : skill === 'reading' ? 'pinyin' : 'sens'
  const result = (correct: boolean) => {
    const at = now()
    void db.recordTraining(entry.id, `retry-${skill}`, correct, at, localDateOf(at).local_date)
    setTries((t) => ({ n: t.n + 1, ok: t.ok + (correct ? 1 : 0) })); window.scrollTo(0, 0)
  }
  return (
    <div className="stack">
      <p className="body-m on-variant" style={{ margin: 0, textAlign: 'center' }}>Note enregistrée · {tries.n === 0 ? 'entraînez-vous sur ce mot' : `${tries.ok} / ${tries.n} réussi(s)`}</p>
      <PracticeCard key={tries.n} word={entry} from={from} to={to} voice={voice} voiceName={voiceName} onResult={result} />
      {skill === 'writing' && (strokes
        ? <div className="card"><StrokeTrainer text={entry.simplified} initialMode="guided" onPracticeComplete={(ch, m) => void db.recordPractice(entry.id, ch, m)} /></div>
        : <button className="btn tonal m" onClick={() => setStrokes(true)}><Icon name="gesture" />S’entraîner au tracé</button>)}
      <button className="btn outlined m" onClick={onNext}><Icon name="skip_next" />Suivant</button>
    </div>
  )
}
