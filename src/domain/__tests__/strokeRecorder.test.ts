import { describe, expect, it } from 'vitest'
import { clear, emptyRecorder, isPalmTouch, lock, PALM_CONTACT_PX, pointerCancel, pointerDown, pointerMove, pointerUp, undo } from '../strokeRecorder'

const p = (x: number, y: number, t = 0) => ({ x, y, t })

describe('strokeRecorder', () => {
  it('records a complete stroke', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerMove(s, 1, p(5, 5)); s = pointerUp(s, 1)
    expect(s.strokes).toHaveLength(1)
    expect(s.strokes[0]!.points).toHaveLength(2)
    expect(s.active).toBeNull()
  })
  it('ignores a second finger during a stroke', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerDown(s, 2, p(9, 9)); s = pointerMove(s, 2, p(10, 10)); s = pointerUp(s, 2)
    expect(s.active?.pointerId).toBe(1)
    expect(s.strokes).toHaveLength(0)
  })
  it('rejects palm touches in stylus-only mode or with large contact area', () => {
    expect(isPalmTouch({ pointerType: 'touch', stylusOnly: true })).toBe(true)
    expect(isPalmTouch({ pointerType: 'pen', stylusOnly: true })).toBe(false)
    expect(isPalmTouch({ pointerType: 'mouse', stylusOnly: true })).toBe(false)
    expect(isPalmTouch({ pointerType: 'touch', width: PALM_CONTACT_PX, height: 12 })).toBe(true)
    expect(isPalmTouch({ pointerType: 'touch', width: 12, height: 12 })).toBe(false)

    const s0 = emptyRecorder()
    expect(pointerDown(s0, 1, p(0, 0), { pointerType: 'touch', stylusOnly: true })).toBe(s0)
    expect(pointerDown(s0, 2, p(0, 0), { pointerType: 'touch', width: PALM_CONTACT_PX, height: PALM_CONTACT_PX })).toBe(s0)
    const sPen = pointerDown(s0, 3, p(1, 2), { pointerType: 'pen', stylusOnly: true })
    expect(sPen.active?.pointerId).toBe(3)
  })
  it('discards an active touch stroke when a stylus takes over', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0), { pointerType: 'touch' })
    s = pointerMove(s, 1, p(2, 2))
    s = pointerDown(s, 2, p(10, 10), { pointerType: 'pen' })
    expect(s.strokes).toHaveLength(0)
    expect(s.active?.pointerId).toBe(2)
    expect(s.active?.pointerType).toBe('pen')
    s = pointerUp(s, 2)
    expect(s.strokes).toHaveLength(1)
    expect(s.strokes[0]!.points[0]).toEqual(p(10, 10))
  })
  it('keeps a pointercancel stroke flagged as cancelled', () => {
    let s = pointerDown(emptyRecorder(), 1, p(0, 0))
    s = pointerMove(s, 1, p(1, 1)); s = pointerCancel(s, 1)
    expect(s.strokes[0]!.cancelled).toBe(true)
  })
  it('lock freezes: no more add, clear or undo', () => {
    let s = pointerUp(pointerDown(emptyRecorder(), 1, p(0, 0)), 1)
    s = lock(s)
    expect(pointerDown(s, 1, p(1, 1))).toBe(s)
    expect(clear(s).strokes).toHaveLength(1)
    expect(undo(s).strokes).toHaveLength(1)
  })
  it('lock includes an in-progress stroke', () => {
    const s = lock(pointerMove(pointerDown(emptyRecorder(), 1, p(0, 0)), 1, p(2, 2)))
    expect(s.strokes).toHaveLength(1)
  })
  it('supports undo and clear before lock', () => {
    let s = pointerUp(pointerDown(emptyRecorder(), 1, p(0, 0)), 1)
    s = pointerUp(pointerDown(s, 1, p(0, 0)), 1)
    expect(undo(s).strokes).toHaveLength(1)
    expect(clear(s).strokes).toHaveLength(0)
  })
})
