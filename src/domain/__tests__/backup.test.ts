import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalContent, validateBackup } from '../backup'

const REV = '11111111-1111-4111-8111-111111111111'
const valid = () => ({
  format: BACKUP_FORMAT, format_version: BACKUP_FORMAT_VERSION, exported_at_utc: '2026-11-14T10:00:00.000Z', schema_version: 2,
  entry_revisions: [{ id: REV, entry_id: '22222222-2222-4222-8222-222222222222', simplified: '学生', traditional: '學生', pinyin_canonical: 'xue2 sheng5', meaning_fr: 'étudiant', meaning_en: null, notes: null, source_json: '{}', created_at_utc: '2026-11-14T09:00:00.000Z', archived_at_utc: null }],
  skill_states: [{ entry_revision_id: REV, skill: 'reading', availability: 'active', scheduler_card_json: '{}', due_at_utc: null, scheduler_library_version: '6.0.0', scheduler_model: 'FSRS-7', scheduler_config_id: 'cfg', updated_at_utc: '2026-11-14T09:00:00.000Z' }],
  review_events: [{ id: '33333333-3333-4333-8333-333333333333', session_id: '44444444-4444-4444-8444-444444444444', entry_revision_id: REV, skill: 'reading', exercise_type: 'reading_recall', evaluation_method: 'self_assessment', rating: 'good', autonomy_declared: 1, solution_revealed_early: 0, reviewed_at_utc: '2026-11-14T09:30:00.000Z', local_date: '2026-11-14', tz_offset_minutes: 60, scheduler_library_version: '6.0.0', scheduler_model: 'FSRS-7', schema_version: 1 }],
  audio_qualifications: [{ entry_revision_id: REV, voice_engine: 'com.google.android.tts', voice_id: 'v', android_locale: 'zh-CN', status: 'verified' as const, audio_source: 'tts' as const, verified_at_utc: '2026-11-14T09:00:00.000Z' }],
  practice_events: [{ id: '55555555-5555-4555-8555-555555555555', entry_revision_id: REV, character: '学', activity: 'guided_strokes' as const, mistakes: 2, created_at_utc: '2026-11-14T09:00:00.000Z' }],
  scheduler_configs: [{ id: 'cfg', library: 'ts-fsrs', library_version: '6.0.0', model: 'FSRS-7', config_json: '{}', created_at_utc: '2026-11-14T09:00:00.000Z' }],
  settings: [{ key: 'reminder', value_json: '{"enabled":false}' }],
})

describe('validateBackup', () => {
  it('accepte un export valide', () => {
    expect(validateBackup(JSON.stringify(valid()), 2).ok).toBe(true)
  })
  it('rejette un JSON tronqué', () => {
    const r = validateBackup(JSON.stringify(valid()).slice(0, 50), 2)
    expect(r.ok).toBe(false)
  })
  it('rejette une version de schéma différente', () => {
    expect(validateBackup(JSON.stringify(valid()), 1).ok).toBe(false)
  })
  it('rejette une référence orpheline', () => {
    const b = valid(); b.review_events[0]!.entry_revision_id = '99999999-9999-4999-8999-999999999999'
    expect(validateBackup(JSON.stringify(b), 2).ok).toBe(false)
  })
  it('rejette un id dupliqué et une note inconnue', () => {
    const b = valid(); b.review_events.push({ ...b.review_events[0]!, rating: 'perfect' })
    const r = validateBackup(JSON.stringify(b), 2)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.join()).toMatch(/dupliqué/)
  })
  it('rejette une config scheduler inconnue (versions de scheduler validées)', () => {
    const b = valid(); b.skill_states[0]!.scheduler_config_id = 'autre'
    expect(validateBackup(JSON.stringify(b), 2).ok).toBe(false)
  })
  it('rejette une qualification audio orpheline', () => {
    const b = valid(); b.audio_qualifications[0]!.entry_revision_id = '99999999-9999-4999-8999-999999999999'
    expect(validateBackup(JSON.stringify(b), 2).ok).toBe(false)
  })
  it('empreinte indépendante de l’ordre', () => {
    const a = valid(); const b = valid()
    b.entry_revisions.push({ ...a.entry_revisions[0]!, id: '00000000-0000-4000-8000-000000000000' })
    a.entry_revisions.unshift({ ...a.entry_revisions[0]!, id: '00000000-0000-4000-8000-000000000000' })
    expect(canonicalContent(a)).toBe(canonicalContent(b))
  })
})
