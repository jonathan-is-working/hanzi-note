import { describe, expect, it } from 'vitest'
import { heatmap, level } from '../activity'
import { audioStatus, type AudioQualificationRow } from '../audio'
import { nextReminder } from '../reminder'

describe('heatmap (FR-ACT-01, AT-12)', () => {
  it('seuils 0/1–4/5–9/10–19/20+', () => {
    expect([0, 1, 4, 5, 9, 10, 19, 20, 99].map(level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
  it('84 cases, lundi en tête, aujourd’hui dans la dernière colonne', () => {
    const cells = heatmap([], '2026-11-14') // samedi
    expect(cells).toHaveLength(84)
    expect(new Date(`${cells[0]!.date}T00:00:00Z`).getUTCDay()).toBe(1)
    expect(cells.findIndex((c) => c.date === '2026-11-14')).toBe(77 + 5)
    expect(cells.at(-1)!.future).toBe(true)
  })
  it('au plus une contribution par (entrée, compétence, date)', () => {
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
  it('non vérifié par défaut', () => expect(audioStatus([], 'a', v1)).toBe('unverified'))
  it('vérifié pour la voix courante', () => expect(audioStatus([row('verified')], 'a', v1)).toBe('verified'))
  it('voix changée → stale', () => expect(audioStatus([row('verified')], 'a', v2)).toBe('stale'))
  it('moteur changé → stale', () => expect(audioStatus([row('verified')], 'a', { ...v1, voice_engine: 'com.other.tts' })).toBe('stale'))
  it('jugé incorrect', () => expect(audioStatus([row('unavailable')], 'a', v1)).toBe('unavailable'))
})

describe('nextReminder (FR-NOTIF-02)', () => {
  const at = (s: string) => new Date(s)
  it('aujourd’hui 19 h si une échéance connue', () => {
    const r = nextReminder({ now: at('2026-11-14T08:00:00'), hour: 19, dueTimes: [at('2026-11-14T07:00:00')], todayQueueEmpty: false })
    expect(r).toEqual(at('2026-11-14T19:00:00'))
  })
  it('rien de dû → aucune notification', () => {
    expect(nextReminder({ now: at('2026-11-14T08:00:00'), hour: 19, dueTimes: [at('2026-11-20T07:00:00')], todayQueueEmpty: true })).toBeNull()
  })
  it('après 19 h → demain 19 h', () => {
    expect(nextReminder({ now: at('2026-11-14T20:00:00'), hour: 19, dueTimes: [at('2026-11-15T10:00:00')], todayQueueEmpty: true })).toEqual(at('2026-11-15T19:00:00'))
  })
  it('séance du jour terminée → pas de rappel aujourd’hui', () => {
    expect(nextReminder({ now: at('2026-11-14T12:00:00'), hour: 19, dueTimes: [at('2026-11-14T07:00:00')], todayQueueEmpty: true })).toEqual(at('2026-11-15T19:00:00'))
  })
})
