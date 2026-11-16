import { useEffect, useMemo, useRef, useState } from 'react'
import * as db from '../../adapters/db'
import { speak } from '../../adapters/tts'
import { now } from '../../app/clock'
import { getVoiceName } from '../../app/services'
import { toMarked } from '../../domain/pinyin'
import { localDateOf } from '../../domain/reviewPolicy'
import * as R from '../../domain/strokeRecorder'
import { availableModes, MODES, pickNext, RANDOM_MODE, type Face, type Pick, type TrainingWord } from '../../domain/training'
import { WritingCanvas } from '../components/WritingCanvas'
import { Progress, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

/** Entraînement libre : illimité, hors calendrier SRS (journal training_event seulement). */
export function TrainingScreen() {
  const { snap, back } = useApp()
  const [theme, setTheme] = useState<string | null>(null)
  const [mode, setMode] = useState<string>(RANDOM_MODE)
  const [running, setRunning] = useState(false)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const voice = !!snap?.voice

  const themes = useMemo(() => [...new Set((snap?.entries ?? []).map((e) => e.theme).filter((t): t is string => !!t))].sort(), [snap])
  const words: TrainingWord[] = useMemo(() => (snap?.entries ?? []).filter((e) => !theme || e.theme === theme), [snap, theme])
  const modes = availableModes(words, voice)

  if (running) return <Session words={words} modeId={mode} voice={voice} voiceName={voiceName} onExit={() => setRunning(false)} />
  return (
    <>
      <TopBar title="S’entraîner" onBack={back} />
      <main className="page no-nav screen-enter">
        {themes.length > 0 && (
          <section className="section" aria-labelledby="t-theme">
            <h2 id="t-theme" className="title-s on-variant">Mots</h2>
            <div className="chips">
              <button className="chip" aria-pressed={theme === null} onClick={() => setTheme(null)}>Tous · {snap?.entries.length}</button>
              {themes.map((t) => <button key={t} className="chip" aria-pressed={theme === t} onClick={() => setTheme(t)}>{t}</button>)}
            </div>
          </section>
        )}
        <section className="section" aria-labelledby="t-mode">
          <h2 id="t-mode" className="title-s on-variant">Dominante</h2>
          <div className="list" role="radiogroup" aria-label="Dominante">
            <label className="item check-row">
              <input type="radio" name="mode" checked={mode === RANDOM_MODE} onChange={() => setMode(RANDOM_MODE)} />
              <span className="grow"><span className="body-l">Aléatoire</span><span className="body-m supporting">Toutes les combinaisons mélangées</span></span>
            </label>
            {MODES.map((m) => {
              const ok = modes.some((x) => x.id === m.id)
              return (
                <label key={m.id} className="item check-row" style={{ opacity: ok ? 1 : 0.38 }}>
                  <input type="radio" name="mode" disabled={!ok} checked={mode === m.id} onChange={() => setMode(m.id)} />
                  <span className="grow body-l">{m.label}</span>
                </label>
              )
            })}
          </div>
        </section>
        <div className="sticky-actions">
          <button className="btn filled m block" disabled={!words.length} onClick={() => { void getVoiceName().then(setVoiceName); setRunning(true) }}>
            <Icon name="play_arrow" />Commencer · {words.length} mot(s)
          </button>
        </div>
      </main>
    </>
  )
}

function Face({ face, w, big, voiceName }: { face: Face; w: TrainingWord; big?: boolean; voiceName: string | null }) {
  if (face === 'hanzi') return <span className={big ? 'hz-hero' : 'hz-l'} lang="zh-CN" translate="no" style={big ? { fontSize: [...w.simplified].length <= 2 ? 96 : 64 } : undefined}>{w.simplified}</span>
  if (face === 'pinyin') return <span className={big ? 'display-m' : 'headline-s'}>{toMarked(w.pinyin_canonical, ' ')}</span>
  if (face === 'sens') return <span className={big ? 'headline-m' : 'body-l'} style={{ maxWidth: '24ch' }}>{w.meaning_fr ?? w.meaning_en}</span>
  return <button className="btn tonal l" onClick={() => void speak(w.simplified, voiceName).catch(() => undefined)}><Icon name="volume_up" />Écouter</button>
}

/**
 * Une carte d'entraînement : face montrée → réponse (dessin libre si la réponse est le caractère)
 * → révélation → « À revoir » / « Je savais ». Réutilisée par la séance libre et par le
 * réentraînement après « Again » en révision (sans effet sur le SRS).
 */
export function PracticeCard({ word, from, to, voice, voiceName, onResult }: { word: TrainingWord; from: Face; to: Face; voice: boolean; voiceName: string | null; onResult: (correct: boolean) => void }) {
  const [revealed, setRevealed] = useState(false)
  const [rec, setRec] = useState(R.emptyRecorder)
  const writes = to === 'hanzi'
  const zones = Math.max(1, [...word.simplified].length)
  useEffect(() => { if (from === 'audio') void speak(word.simplified, voiceName).catch(() => undefined) }, [word, from, voiceName])
  return (
    <div className="exercise stack">
      <div className="prompt-hz" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, textAlign: 'center' }}>
        <Face face={from} w={word} big voiceName={voiceName} />
        {from === 'pinyin' && to === 'hanzi' && <span className="body-l on-variant">{word.meaning_fr ?? word.meaning_en}</span>}
      </div>
      {writes && <WritingCanvas zones={zones} state={rec} setState={setRec} />}
      {!revealed ? (
        <div className="reveal-actions">
          <button className="btn filled m" onClick={() => { setRevealed(true); setRec(R.lock) }}><Icon name="visibility" />Révéler</button>
          {writes && <button className="btn outlined s" disabled={!rec.strokes.length} onClick={() => setRec(R.clear)}><Icon name="ink_eraser" />Effacer</button>}
        </div>
      ) : (
        <>
          <div className="answer-box">
            <span className="hz-l" lang="zh-CN" translate="no">{word.simplified}</span>
            <span className="headline-s">{toMarked(word.pinyin_canonical, ' ')}</span>
            <span className="body-l">{word.meaning_fr ?? word.meaning_en}</span>
            {voice && <button className="btn text s" onClick={() => void speak(word.simplified, voiceName).catch(() => undefined)}><Icon name="volume_up" />Écouter</button>}
          </div>
          <div className="btn-group">
            <button className="btn tonal m" onClick={() => onResult(false)}><Icon name="replay" />À revoir</button>
            <button className="btn filled m" onClick={() => onResult(true)}><Icon name="check" />Je savais</button>
          </div>
        </>
      )}
    </div>
  )
}

function Session({ words, modeId, voice, voiceName, onExit }: { words: TrainingWord[]; modeId: string; voice: boolean; voiceName: string | null; onExit: () => void }) {
  const recent = useRef<string[]>([])
  const misses = useRef(new Map<string, number>())
  const first = useRef<Pick | null>(pickNext(words, modeId, voice, [], misses.current))
  const [card, setCard] = useState<Pick | null>(first.current)
  const [score, setScore] = useState({ done: 0, ok: 0 })

  if (!card) return <><TopBar title="S’entraîner" onBack={onExit} /><main className="page no-nav"><p className="empty body-m">Aucun mot ne convient à cette dominante.</p></main></>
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
          <button className="icon-btn" aria-label="Terminer l’entraînement" onClick={onExit}><Icon name="close" /></button>
          <h1 className="title-m emph">{mode.label}</h1>
          <span className="label-l on-variant tnum" style={{ padding: '0 12px' }}>{score.ok} / {score.done}</span>
        </div>
        <div className="review-head"><Progress value={score.ok} max={Math.max(score.done, 1)} label="Réussite" /></div>
      </header>
      <main className="page no-nav review training">
        <PracticeCard key={`${score.done}-${word.id}`} word={word} from={mode.from} to={mode.to} voice={voice} voiceName={voiceName} onResult={answer} />
      </main>
    </>
  )
}
