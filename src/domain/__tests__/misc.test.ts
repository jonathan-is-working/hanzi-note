import { describe, expect, it } from 'vitest'
import { heatmap, level } from '../activity'
import { audioStatus, type AudioQualificationRow } from '../audio'
import { nextReminder } from '../reminder'

describe('heatmap (FR-ACT-01, AT-12)', () => {
  it('uses 0/1–4/5–9/10–19/20+ thresholds', () => {
    expect([0, 1, 4, 5, 9, 10, 19, 20, 99].map(level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
  it('has 84 cells, Monday first, today in the last column', () => {
    const cells = heatmap([], '2026-11-14') // Saturday
    expect(cells).toHaveLength(84)
    expect(new Date(`${cells[0]!.date}T00:00:00Z`).getUTCDay()).toBe(1)
    expect(cells.findIndex((c) => c.date === '2026-11-14')).toBe(77 + 5)
    expect(cells.at(-1)!.future).toBe(true)
  })
  it('counts at most one contribution per (entry, skill, date)', () => {
    const ev = [
      { entry_revision_id: 'a', skill: 'reading', local_date: '2026-11-14' },
      { entry_revision_id: 'a', skill: 'reading', local_date: '2026-11-14' },
      { entry_revision_id: 'a', skill: 'writing', local_date: '2026-11-14' },
    ]
    expect(heatmap(ev, '2026-11-14').find((c) => c.date === '2026-11-14')!.count).toBe(2)
  })
})

describe('audioStatus (FR-AUDIO-02)', () => {
  const v1 = { voice_engine: 'com.google.android.tts', voice_id: 'cmn-cn-x-ccc-local', android_locale: 'zh-CN' }
  const v2 = { ...v1, voice_id: 'cmn-cn-x-ssa-local' }
  const row = (status: AudioQualificationRow['status'], v = v1): AudioQualificationRow => ({ ...v, entry_revision_id: 'a', status, audio_source: 'tts', verified_at_utc: '2026-11-14T00:00:00Z' })
  it('is unverified by default', () => expect(audioStatus([], 'a', v1)).toBe('unverified'))
  it('is verified for the current voice', () => expect(audioStatus([row('verified')], 'a', v1)).toBe('verified'))
  it('voice changed → stale', () => expect(audioStatus([row('verified')], 'a', v2)).toBe('stale'))
  it('engine changed → stale', () => expect(audioStatus([row('verified')], 'a', { ...v1, voice_engine: 'com.other.tts' })).toBe('stale'))
  it('judged incorrect', () => expect(audioStatus([row('unavailable')], 'a', v1)).toBe('unavailable'))
})

describe('nextReminder (FR-NOTIF-02)', () => {
  const at = (s: string) => new Date(s)
  it('fires today at 19:00 when a due date is known', () => {
    const r = nextReminder({ now: at('2026-11-14T08:00:00'), hour: 19, dueTimes: [at('2026-11-14T07:00:00')], todayQueueEmpty: false })
    expect(r).toEqual(at('2026-11-14T19:00:00'))
  })
  it('nothing due → no notification', () => {
    expect(nextReminder({ now: at('2026-11-14T08:00:00'), hour: 19, dueTimes: [at('2026-11-20T07:00:00')], todayQueueEmpty: true })).toBeNull()
  })
  it('after 19:00 → tomorrow 19:00', () => {
    expect(nextReminder({ now: at('2026-11-14T20:00:00'), hour: 19, dueTimes: [at('2026-11-15T10:00:00')], todayQueueEmpty: true })).toEqual(at('2026-11-15T19:00:00'))
  })
  it('session done today → no reminder today', () => {
    expect(nextReminder({ now: at('2026-11-14T12:00:00'), hour: 19, dueTimes: [at('2026-11-14T07:00:00')], todayQueueEmpty: true })).toEqual(at('2026-11-15T19:00:00'))
  })
})
