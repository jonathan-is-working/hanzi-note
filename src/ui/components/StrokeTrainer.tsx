import { useEffect, useRef, useState } from 'react'
import HanziWriter from 'hanzi-writer'
import { hasStrokeData, loadCharData, loadStrokeIndex } from '../../adapters/strokes'
import { t } from '../../i18n'
import { Icon } from '../m3/Icon'
import { notifyPenActivity, shouldRejectTouch } from '../palmRejection'
import { StylusToggle } from './WritingCanvas'

/**
 * Strokes: Animation (order and direction, looping, active stroke in red → ink),
 * Guided (outline shown, hint after 2 misses), Free (no model: the stroke stays, a wrong stroke is removed).
 * In both quizzes a rejected stroke never advances. No SRS grade.
 */
export const GUIDED_LENIENCY = 1.0
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || undefined
const activeStrokeColor = () => (document.documentElement.dataset.theme === 'dark' ? '#ff5252' : '#d32f2f')
const pause = (ms: number) => new Promise<void>((res) => { setTimeout(res, ms) })
type Mode = 'animate' | 'guided' | 'free'

async function animateWriterStrokes(w: HanziWriter, hostEl: HTMLElement, delayMs: number, isCancelled: () => boolean) {
  const paths = hostEl.querySelectorAll<SVGPathElement>('svg > g > g:nth-of-type(2) path')
  const red = activeStrokeColor()
  for (let i = 0; i < paths.length; i++) {
    if (isCancelled()) return
    const path = paths[i]
    if (path) {
      path.style.transition = 'stroke 150ms ease'
      path.style.stroke = red
    }
    await w.animateStroke(i)
    if (isCancelled()) return
    await pause(delayMs)
    if (isCancelled()) return
    if (path) path.style.stroke = ''
  }
}

export function StrokeTrainer({ text, onPracticeComplete, initialMode = 'animate', compact = false, guidedOnly = false }: {
  text: string
  onPracticeComplete?: (ch: string, mistakes: number) => void
  initialMode?: Mode
  compact?: boolean
  /** Guided tracing without the mode picker; moves on to the next character by itself. */
  guidedOnly?: boolean
}) {
  const chars = [...text].filter((c) => /\p{Script=Han}/u.test(c))
  const [idx, setIdx] = useState(0)
  const ch = chars[idx] ?? ''
  const last = idx >= chars.length - 1
  const [mode, setMode] = useState<Mode>(guidedOnly ? 'guided' : initialMode)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [run, setRun] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const onDone = useRef(onPracticeComplete)
  onDone.current = onPracticeComplete

  useEffect(() => { void loadStrokeIndex().then(() => setReady(true)) }, [])

  // Stylus palm rejection + pointer bridge for HanziWriter (which only listens to mouse & touch[0]).
  // Normal finger touch passes straight through untouched unless stylus protection is active.
  useEffect(() => {
    const el = host.current
    if (!el) return
    let activePenId: number | null = null
    let lastPenBridgeAt = 0
    const targetSvg = () => el.querySelector('svg')
    const fireMouse = (type: 'mousedown' | 'mousemove' | 'mouseup', e: PointerEvent) => {
      const svg = targetSvg()
      if (!svg) return
      svg.dispatchEvent(new MouseEvent(type, {
        bubbles: type === 'mouseup',
        cancelable: true,
        clientX: e.clientX,
        clientY: e.clientY,
        buttons: type === 'mouseup' ? 0 : 1,
      }))
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'pen') {
        notifyPenActivity()
        activePenId = e.pointerId
        lastPenBridgeAt = Date.now()
        e.preventDefault()
        e.stopPropagation()
        try { el.setPointerCapture(e.pointerId) } catch { /* synthetic */ }
        fireMouse('mousedown', e)
        return
      }
      if (e.pointerType === 'touch' && (activePenId !== null || shouldRejectTouch())) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'pen') {
        notifyPenActivity()
        if (activePenId === e.pointerId) {
          e.preventDefault()
          e.stopPropagation()
          fireMouse('mousemove', e)
        }
      }
    }
    const onPointerEnd = (e: PointerEvent) => {
      if (activePenId !== null && activePenId === e.pointerId) {
        notifyPenActivity()
        activePenId = null
        lastPenBridgeAt = Date.now()
        e.preventDefault()
        e.stopPropagation()
        fireMouse('mouseup', e)
      }
    }
    const onTouch = (e: TouchEvent) => {
      if (activePenId !== null || shouldRejectTouch()) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }
    const onMouse = (e: MouseEvent) => {
      // Drop browser-generated compatibility mouse events while driving HanziWriter from pen PointerEvents.
      if (e.isTrusted && (activePenId !== null || Date.now() - lastPenBridgeAt < 500)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }
    el.addEventListener('pointerdown', onPointerDown, { capture: true })
    el.addEventListener('pointermove', onPointerMove, { capture: true })
    el.addEventListener('pointerup', onPointerEnd, { capture: true })
    el.addEventListener('pointercancel', onPointerEnd, { capture: true })
    el.addEventListener('touchstart', onTouch, { capture: true, passive: false })
    el.addEventListener('touchmove', onTouch, { capture: true, passive: false })
    el.addEventListener('touchend', onTouch, { capture: true, passive: false })
    el.addEventListener('touchcancel', onTouch, { capture: true, passive: false })
    el.addEventListener('mousedown', onMouse, { capture: true })
    return () => {
      el.removeEventListener('pointerdown', onPointerDown, { capture: true })
      el.removeEventListener('pointermove', onPointerMove, { capture: true })
      el.removeEventListener('pointerup', onPointerEnd, { capture: true })
      el.removeEventListener('pointercancel', onPointerEnd, { capture: true })
      el.removeEventListener('touchstart', onTouch, { capture: true })
      el.removeEventListener('touchmove', onTouch, { capture: true })
      el.removeEventListener('touchend', onTouch, { capture: true })
      el.removeEventListener('touchcancel', onTouch, { capture: true })
      el.removeEventListener('mousedown', onMouse, { capture: true })
    }
  }, [ready, ch, idx, mode, run])

  useEffect(() => {
    const el = host.current
    if (!el || !ready || !ch) return
    el.innerHTML = ''
    setStatus('')
    if (!hasStrokeData(ch)) { setStatus(t('strokes.unavailable')); return }
    let cancelled = false
    let advance: number | undefined
    const isCancelled = () => cancelled
    const maxDim = compact ? Math.min(220, Math.floor(window.innerHeight * 0.3)) : 280
    const size = Math.max(150, Math.min(maxDim, window.innerWidth - 80))
    const w = HanziWriter.create(el, ch, {
      width: size, height: size, padding: compact ? 8 : 12, charDataLoader: loadCharData,
      strokeColor: css('--md-sys-color-on-surface'), outlineColor: css('--md-sys-color-outline-variant'),
      drawingColor: css('--md-sys-color-primary'), highlightColor: css('--md-sys-color-tertiary'), radicalColor: null,
      showCharacter: false, showOutline: mode !== 'free',
      strokeAnimationSpeed: 1, delayBetweenStrokes: 250, drawingWidth: compact ? 24 : 28,
    })
    if (mode === 'animate') {
      void (async () => {
        while (!cancelled) {
          await w.hideCharacter({ duration: 0 })
          if (cancelled) return
          await animateWriterStrokes(w, el, 250, isCancelled)
          if (cancelled) return
          await pause(900)
        }
      })()
    } else {
      void w.quiz({
        leniency: GUIDED_LENIENCY, acceptBackwardsStrokes: false, highlightOnComplete: false, markStrokeCorrectAfterMisses: false,
        showHintAfterMisses: mode === 'guided' ? 2 : false,
        onComplete: (d) => { setStatus(d.totalMistakes ? t('strokes.doneMistakes', { n: d.totalMistakes }) : t('strokes.doneClean')); onDone.current?.(ch, d.totalMistakes); if (guidedOnly && !last) advance = window.setTimeout(() => setIdx((i) => i + 1), 500) },
      })
    }
    return () => { cancelled = true; window.clearTimeout(advance); el.innerHTML = '' }
  }, [ch, idx, last, mode, ready, run, compact, guidedOnly])

  if (!chars.length) return null
  const pick = (m: Mode) => { setMode(m); setRun((r) => r + 1) }
  return (
    <div className={`trainer ${compact ? 'compact' : ''}`}>
      {chars.length > 1 && (
        <div className="cbg" role="group" aria-label={t('strokes.character')}>
          {chars.map((c, i) => <button key={i} aria-pressed={i === idx} onClick={() => { setIdx(i); setRun((r) => r + 1) }}><span className="hz" lang="zh-CN" translate="no">{c}</span></button>)}
        </div>
      )}
      {!guidedOnly && <div className="cbg" role="group" aria-label={t('strokes.mode')}>
        <button aria-pressed={mode === 'animate'} onClick={() => pick('animate')}><Icon name="play_arrow" size={18} />{t('strokes.animation')}</button>
        <button aria-pressed={mode === 'guided'} onClick={() => pick('guided')}>{t('strokes.guided')}</button>
        <button aria-pressed={mode === 'free'} onClick={() => pick('free')}>{t('strokes.free')}</button>
      </div>}
      <div ref={host} className="writer" data-drawing={mode !== 'animate' ? 'true' : undefined} />
      <div className="row-wrap" style={{ justifyContent: 'center', minHeight: 40 }}>
        {status && <span className="body-m on-variant" role="status">{status}</span>}
        <button className="btn text s" onClick={() => setRun((r) => r + 1)}><Icon name="replay" />{t('strokes.restart')}</button>
        {mode !== 'animate' && <StylusToggle />}
      </div>
    </div>
  )
}

/**
 * Compact looping stroke-order animation for revealed cards (infinite mode & review).
 * Renders all Han characters of a word side-by-side and animates each stroke in red → ink in a loop.
 */
export function StrokeLoop({ text }: { text: string }) {
  const chars = [...text].filter((c) => c.trim().length > 0)
  const [ready, setReady] = useState(false)
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => { void loadStrokeIndex().then(() => setReady(true)) }, [])

  useEffect(() => {
    const el = host.current
    if (!el || !ready || !chars.length) return
    el.innerHTML = ''
    let cancelled = false
    const isCancelled = () => cancelled

    const n = chars.length
    const maxW = Math.max(160, Math.min(440, window.innerWidth - 72))
    const boxSize = Math.max(64, Math.min(n === 1 ? 128 : n === 2 ? 104 : n === 3 ? 88 : 74, Math.floor((maxW - (n - 1) * 8) / n)))

    const items: Array<{ w: HanziWriter; box: HTMLDivElement }> = []
    for (const c of chars) {
      const box = document.createElement('div')
      box.className = 'stroke-loop-box'
      box.style.width = `${boxSize}px`
      box.style.height = `${boxSize}px`
      el.appendChild(box)
      if (!/\p{Script=Han}/u.test(c) || !hasStrokeData(c)) {
        const span = document.createElement('span')
        span.className = 'hz-l'
        span.lang = 'zh-CN'
        span.translate = false
        span.textContent = c
        box.appendChild(span)
        continue
      }
      const w = HanziWriter.create(box, c, {
        width: boxSize, height: boxSize, padding: 6, charDataLoader: loadCharData,
        strokeColor: css('--md-sys-color-on-surface'), outlineColor: css('--md-sys-color-outline-variant'),
        radicalColor: null, showCharacter: false, showOutline: true, strokeAnimationSpeed: 1.15,
      })
      items.push({ w, box })
    }

    if (items.length) {
      void (async () => {
        while (!cancelled) {
          await Promise.all(items.map(({ w }) => w.hideCharacter({ duration: 0 })))
          if (cancelled) return
          for (const { w, box } of items) {
            if (cancelled) return
            await animateWriterStrokes(w, box, 180, isCancelled)
            if (cancelled) return
            if (items.length > 1) await pause(200)
          }
          if (cancelled) return
          await pause(900)
        }
      })()
    }
    return () => { cancelled = true; el.innerHTML = '' }
  }, [text, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!chars.length) return null
  return <div ref={host} className="stroke-loop" aria-hidden="true" />
}
