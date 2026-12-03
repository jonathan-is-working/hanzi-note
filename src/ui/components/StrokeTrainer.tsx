import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { hasStrokeData, loadCharData, loadStrokeIndex } from '../../adapters/strokes'
import { t } from '../../i18n'
import { Icon } from '../m3/Icon'

/**
 * Strokes: Animation (order and direction), Guided (outline shown, hint after 2 misses),
 * Free (no model: the finger stroke stays, a wrong stroke is removed).
 * In both quizzes a rejected stroke never advances. No SRS grade.
 */
export const GUIDED_LENIENCY = 1.0
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || undefined
type Mode = 'animate' | 'guided' | 'free'

export function StrokeTrainer({ text, onPracticeComplete, initialMode = 'animate' }: { text: string; onPracticeComplete?: (ch: string, mistakes: number) => void; initialMode?: Mode }) {
  const chars = [...text].filter((c) => /\p{Script=Han}/u.test(c))
  const [ch, setCh] = useState(chars[0] ?? '')
  const [mode, setMode] = useState<Mode>(initialMode)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [run, setRun] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const onDone = useRef(onPracticeComplete)
  onDone.current = onPracticeComplete

  useEffect(() => { void loadStrokeIndex().then(() => setReady(true)) }, [])

  useEffect(() => {
    const el = host.current
    if (!el || !ready || !ch) return
    el.innerHTML = ''
    setStatus('')
    if (!hasStrokeData(ch)) { setStatus(t('strokes.unavailable')); return }
    const size = Math.min(280, window.innerWidth - 80)
    const w = HanziWriter.create(el, ch, {
      width: size, height: size, padding: 12, charDataLoader: loadCharData,
      strokeColor: css('--md-sys-color-on-surface'), outlineColor: css('--md-sys-color-outline-variant'),
      drawingColor: css('--md-sys-color-primary'), highlightColor: css('--md-sys-color-tertiary'), radicalColor: null,
      showCharacter: mode === 'animate', showOutline: mode !== 'free',
      strokeAnimationSpeed: 1, delayBetweenStrokes: 250, drawingWidth: 28,
    })
    if (mode === 'animate') void w.animateCharacter()
    else void w.quiz({
      leniency: GUIDED_LENIENCY, acceptBackwardsStrokes: false, highlightOnComplete: false, markStrokeCorrectAfterMisses: false,
      showHintAfterMisses: mode === 'guided' ? 2 : false,
      onComplete: (d) => { setStatus(d.totalMistakes ? t('strokes.doneMistakes', { n: d.totalMistakes }) : t('strokes.doneClean')); onDone.current?.(ch, d.totalMistakes) },
    })
    return () => { el.innerHTML = '' }
  }, [ch, mode, ready, run])

  if (!chars.length) return null
  const pick = (m: Mode) => { setMode(m); setRun((r) => r + 1) }
  return (
    <div className="trainer">
      {chars.length > 1 && (
        <div className="cbg" role="group" aria-label={t('strokes.character')}>
          {chars.map((c, i) => <button key={i} aria-pressed={c === ch} onClick={() => { setCh(c); setRun((r) => r + 1) }}><span className="hz" lang="zh-CN" translate="no">{c}</span></button>)}
        </div>
      )}
      <div className="cbg" role="group" aria-label={t('strokes.mode')}>
        <button aria-pressed={mode === 'animate'} onClick={() => pick('animate')}><Icon name="play_arrow" size={18} />{t('strokes.animation')}</button>
        <button aria-pressed={mode === 'guided'} onClick={() => pick('guided')}>{t('strokes.guided')}</button>
        <button aria-pressed={mode === 'free'} onClick={() => pick('free')}>{t('strokes.free')}</button>
      </div>
      <div ref={host} className="writer" />
      <div className="row-wrap" style={{ justifyContent: 'center', minHeight: 40 }}>
        {status && <span className="body-m on-variant" role="status">{status}</span>}
        <button className="btn text s" onClick={() => setRun((r) => r + 1)}><Icon name="replay" />{t('strokes.restart')}</button>
      </div>
    </div>
  )
}
