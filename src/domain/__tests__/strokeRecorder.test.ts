import { describe, expect, it } from 'vitest'
import { clear, emptyRecorder, lock, pointerCancel, pointerDown, pointerMove, pointerUp, undo } from '../strokeRecorder'

const p = (x: number, y: number, t = 0) => ({ x, y, t })

describe('strokeRecorder', () => {
  it('enregistre un trait complet', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerMove(s, 1, p(5, 5)); s = pointerUp(s, 1)
    expect(s.strokes).toHaveLength(1)
    expect(s.strokes[0]!.points).toHaveLength(2)
    expect(s.active).toBeNull()
  })
  it('ignore un 2e doigt pendant un trait', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerDown(s, 2, p(9, 9)); s = pointerMove(s, 2, p(10, 10)); s = pointerUp(s, 2)
    expect(s.active?.pointerId).toBe(1)
    expect(s.strokes).toHaveLength(0)
  })
  it('pointercancel conserve le trait marqué annulé', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerMove(s, 1, p(1, 1)); s = pointerCancel(s, 1)
    expect(s.strokes[0]!.cancelled).toBe(true)
  })
  it('lock fige : plus aucun ajout, effacement ni annulation', () => {
    let s = pointerUp(pointerDown(emptyRecorder(), 1, p(0, 0)), 1)
    s = lock(s)
    expect(pointerDown(s, 1, p(1, 1))).toBe(s)
    expect(clear(s).strokes).toHaveLength(1)
    expect(undo(s).strokes).toHaveLength(1)
  })
  it('lock inclut un trait en cours', () => {
    const s = lock(pointerMove(pointerDown(emptyRecorder(), 1, p(0, 0)), 1, p(2, 2)))
    expect(s.strokes).toHaveLength(1)
  })
  it('undo et clear avant verrouillage', () => {
    let s = pointerUp(pointerDown(emptyRecorder(), 1, p(0, 0)), 1)
    s = pointerUp(pointerDown(s, 1, p(0, 0)), 1)
    expect(undo(s).strokes).toHaveLength(1)
    expect(clear(s).strokes).toHaveLength(0)
  })
})
