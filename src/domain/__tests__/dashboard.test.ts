import { describe, expect, it } from 'vitest'
import { lastDays, stageOf } from '../dashboard'
describe('tableau de bord', () => {
  it('stades', () => {
    expect(stageOf([null, null])).toBe('new')
    expect(stageOf([{ scheduleStatus: 'learning', stability: 1 }, null])).toBe('learning')
    expect(stageOf([{ scheduleStatus: 'review', stability: 30 }, { scheduleStatus: 'review', stability: 8 }])).toBe('known')
    expect(stageOf([{ scheduleStatus: 'review', stability: 30 }])).toBe('mastered')
  })
  it('7 derniers jours, ordre chronologique', () => expect(lastDays('2026-11-15', 3)).toEqual(['2026-11-13', '2026-11-14', '2026-11-15']))
})
