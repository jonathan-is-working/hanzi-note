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
import { useApp } from '../AppContext'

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
  const sessionId = useRef(crypto.randomUUID())
  const eventId = useRef(crypto.randomUUID())
  const pending = useRef<Outcome | null>(null)

  useEffect(() => { void loadSnapshot().then(setSnap); void getVoiceName().then(setVoiceName) }, [])
  const isDone = snap !== null && i >= snap.queue.length
  useEffect(() => { if (isDone) void reload() }, [isDone, reload])

  if (!snap) return <p className="muted">Préparation de la séance…</p>
  const queue = snap.queue
  const finished = i >= queue.length
  const item = queue[i]
  const entry = item && snap.entries.find((e) => e.id === item.entry_revision_id)

  const next = () => { setI((n) => n + 1); setCommitted(false); setStarted(false); setError(null); eventId.current = crypto.randomUUID(); pending.current = null }

  const commit = async (o: Outcome) => {
    if (!entry || !item || busy) return
    pending.current = o
    setBusy(true); setError(null)
    try {
      await grade({ eventId: eventId.current, sessionId: sessionId.current, entry, skill: item.skill, ...o })
      setResults((r) => [...r, o.grade]); setCommitted(true)
      if (item.skill !== 'writing') next()
    } catch (e) {
      setError(`Note NON enregistrée : ${String((e as Error).message ?? e)}`)
    } finally { setBusy(false) }
  }

  const quit = async (asAgain: boolean) => {
    if (asAgain && entry && item && !committed) await commit({ grade: 'again', solutionRevealedEarly: true, autonomyDeclared: false, exerciseType: `${item.skill}_abandoned` })
    await reload(); back()
  }

  if (finished) {
    const by = (g: Grade) => results.filter((r) => r === g).length
    return (
      <section className="card">
        <h2>Séance terminée</h2>
        <p>{results.length} épreuve(s) : {by('again')} Again · {by('hard')} Hard · {by('good')} Good · {by('easy')} Easy</p>
        <p className="muted small">Les mots revus aujourd’hui reviendront lors d’une prochaine séance, même si l’algorithme les juge dus plus tôt.</p>
        <button className="primary" onClick={() => void quit(false)}>Retour</button>
      </section>
    )
  }
  if (!entry || !item) return <p className="error">Entrée introuvable.</p>

  const props: ExerciseProps = { entry, item, snap, voiceName, busy, committed, onStarted: () => setStarted(true), onGrade: (o) => void commit(o), onNext: next }
  return (
    <section className="review">
      <div className="progress">
        <span>{i + 1} / {queue.length} · {SKILL_FR[item.skill]}{item.kind === 'new' ? ' · nouveau' : ''}</span>
        <button onClick={() => (started && !committed ? setQuitAsk(true) : void quit(false))}>Quitter</button>
      </div>
      <div className="bar"><span style={{ width: `${(i / queue.length) * 100}%` }} /></div>
      {quitAsk && (
        <div className="confirm">
          <p>Cette épreuve est commencée. La noter « Again » ?</p>
          <button className="danger" onClick={() => void quit(true)}>Noter Again et quitter</button>{' '}
          <button onClick={() => void quit(false)}>Quitter sans noter</button>{' '}
          <button onClick={() => setQuitAsk(false)}>Continuer</button>
        </div>
      )}
      {error && <div className="error">{error} <button onClick={() => pending.current && void commit(pending.current)}>Réessayer</button></div>}
      {item.skill === 'reading' && <ReadingExercise key={i} {...props} />}
      {item.skill === 'listening' && <ListeningExercise key={i} {...props} />}
      {item.skill === 'writing' && <WritingExercise key={i} {...props} />}
    </section>
  )
}

function Meaning({ e }: { e: EntryRevisionRow }) {
  return <>{e.meaning_fr ?? e.meaning_en}{e.meaning_fr && e.meaning_en ? <span className="muted small"> · EN : {e.meaning_en}</span> : null}</>
}

/** FR-REV-01 : forme → sens + lecture, révélation puis déclaration. */
function ReadingExercise({ entry, snap, voiceName, busy, onStarted, onGrade }: ExerciseProps) {
  const [revealed, setRevealed] = useState(false)
  const [early, setEarly] = useState(false)
  const [meaningOk, setMeaningOk] = useState(false)
  const [readingOk, setReadingOk] = useState(false)
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <p className="muted">Rappelez le <b>sens</b> et la <b>lecture</b> (pinyin avec tons), puis révélez.</p>
      <div className="prompt-hz" lang="zh-CN">{entry.simplified}</div>
      {!revealed ? (
        <div className="row center"><button className="primary big" onClick={() => reveal(false)}>Révéler</button><button onClick={() => reveal(true)}>Je ne sais pas</button></div>
      ) : (
        <>
          <div className="answer-box">
            <div className="py-l">{toMarked(entry.pinyin_canonical, ' ')}</div>
            <div><Meaning e={entry} /></div>
            <AudioButton text={entry.simplified} voiceName={voiceName} status={snap.audio.get(entry.id) ?? 'unverified'} />
          </div>
          {!early && (
            <div className="checks">
              <label><input type="checkbox" checked={meaningOk} onChange={(e) => setMeaningOk(e.target.checked)} /> J’avais le bon sens (pas seulement « je reconnais le mot »)</label>
              <label><input type="checkbox" checked={readingOk} onChange={(e) => setReadingOk(e.target.checked)} /> J’avais la bonne lecture, tons compris</label>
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
  const verified = snap.audio.get(entry.id) === 'verified'
  const homos = homophones(snap.entries, entry)
  const play = () => void speak(entry.simplified, voiceName)
  useEffect(() => { if (verified) play() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!verified) return (
    <div className="exercise">
      <p className="note">Écoute indisponible : audio à vérifier (la voix a peut-être changé). Aucune note n’est enregistrée.</p>
      <button onClick={onNext}>Passer</button>
    </div>
  )
  const reveal = (isEarly: boolean) => { setEarly(isEarly); setRevealed(true); onStarted() }
  return (
    <div className="exercise">
      <p className="muted">Écoutez, identifiez le <b>mot</b> et son <b>sens</b>, puis révélez.</p>
      <div className="row center"><button className="big" onClick={play}>🔊 Réécouter</button></div>
      {!revealed ? (
        <div className="row center"><button className="primary big" onClick={() => reveal(false)}>Révéler</button><button onClick={() => reveal(true)}>Je n’ai pas compris</button></div>
      ) : (
        <>
          <div className="answer-box">
            <div className="prompt-hz small-hz" lang="zh-CN">{entry.simplified}</div>
            <div className="py-l">{toMarked(entry.pinyin_canonical, ' ')}</div>
            <div><Meaning e={entry} /></div>
            {homos.length > 0 && <p className="note small">Homophones également acceptés : {homos.map((h) => `${h.simplified} (${h.meaning_fr ?? h.meaning_en ?? '?'})`).join(' ; ')}</p>}
          </div>
          {!early && <div className="checks"><label><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> J’ai identifié le mot{homos.length ? ' (ou un homophone listé)' : ''} <b>et</b> son sens</label></div>}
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
  const set = (k: keyof typeof crit) => (e: { target: { checked: boolean } }) => setCrit((c) => ({ ...c, [k]: e.target.checked }))
  useEffect(() => { if (rec.strokes.length) onStarted() }, [rec.strokes.length]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="exercise">
      <p className="muted">Écrivez de mémoire, sans aide{zones > 1 ? ` (${zones} caractères, une case chacun)` : ''} :</p>
      <div className="answer-box"><div className="py-l">{toMarked(entry.pinyin_canonical, ' ')}</div><div><Meaning e={entry} /></div></div>
      <div className={rec.locked ? 'compare' : ''}>
        <WritingCanvas zones={zones} state={rec} setState={setRec} />
        {rec.locked && <div className="target" lang="zh-CN">{entry.simplified}</div>}
      </div>
      {!rec.locked ? (
        <div className="row">
          <button onClick={() => setRec(R.undo)} disabled={!rec.strokes.length}>↶ Trait</button>
          <button onClick={() => setRec(R.clear)} disabled={!rec.strokes.length}>Effacer</button>
          <button className="primary" disabled={!rec.strokes.length} onClick={() => setRec(R.lock)}>J’ai terminé</button>
          <button onClick={() => { setEarly(true); setRec(R.lock); onStarted() }}>Voir la réponse (= Again)</button>
        </div>
      ) : !committed ? (
        <>
          {!early && (
            <div className="checks">
              <label><input type="checkbox" checked={crit.allPresent} onChange={set('allPresent')} /> Tous les caractères sont présents</label>
              <label><input type="checkbox" checked={crit.shapeOk} onChange={set('shapeOk')} /> Forme globale correcte</label>
              <label><input type="checkbox" checked={crit.noHint} onChange={set('noHint')} /> Aucun indice utilisé</label>
              <label><input type="checkbox" checked={crit.orderOk} onChange={set('orderOk')} /> Ordre des traits jugé correct (si je sais l’évaluer)</label>
            </div>
          )}
          <p className="muted small">{crit.orderOk && !early ? 'Rappel manuscrit autoévalué ; ordre des traits jugé correct par vous, non vérifié par l’application.' : 'Rappel manuscrit autoévalué ; ordre non vérifié.'}</p>
          <GradeBar busy={busy} allowed={allowedGrades({ skill: 'writing', solutionRevealedEarly: early, writing: crit })}
            onGrade={(g) => onGrade({ grade: g, solutionRevealedEarly: early, autonomyDeclared: !early && g !== 'again', exerciseType: crit.orderOk ? 'writing_free_recall_order_self_checked' : 'writing_free_recall' })} />
        </>
      ) : (
        <div className="card">
          <p className="ok">Note enregistrée. Un entraînement maintenant ne la modifiera pas.</p>
          {train ? <StrokeTrainer text={entry.simplified} onPracticeComplete={(ch, m) => void db.recordPractice(entry.id, ch, m)} />
            : <button onClick={() => setTrain(true)}>S’entraîner au tracé (sans effet sur la note)</button>}
          <div className="row"><button className="primary" onClick={onNext}>Suivant</button></div>
        </div>
      )}
    </div>
  )
}
