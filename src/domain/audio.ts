/**
 * Qualification audio (FR-AUDIO-02/03/05). Une qualification vaut pour UNE
 * entrée (donc une lecture) ET une identité de voix (moteur + voix + locale).
 * Changer de voix ou de moteur rend les vérifications existantes « stale ».
 */
export type AudioStatus = 'unverified' | 'verified' | 'unavailable' | 'stale'

export interface VoiceIdentity { voice_engine: string; voice_id: string; android_locale: string }

export interface AudioQualificationRow extends VoiceIdentity {
  entry_revision_id: string
  status: 'verified' | 'unavailable'
  audio_source: 'tts'
  verified_at_utc: string
}

export const sameVoice = (a: VoiceIdentity, b: VoiceIdentity) => a.voice_engine === b.voice_engine && a.voice_id === b.voice_id && a.android_locale === b.android_locale

export function audioStatus(rows: AudioQualificationRow[], revId: string, current: VoiceIdentity | null): AudioStatus {
  const mine = rows.filter((r) => r.entry_revision_id === revId)
  if (!current) return mine.length ? 'stale' : 'unverified'
  const exact = mine.find((r) => sameVoice(r, current))
  if (exact) return exact.status
  return mine.some((r) => r.status === 'verified') ? 'stale' : 'unverified'
}

export const AUDIO_LABELS: Record<AudioStatus, string> = {
  unverified: 'prononciation non vérifiée',
  verified: 'prononciation vérifiée (cette voix)',
  unavailable: 'prononciation jugée incorrecte',
  stale: 'à revérifier : la voix a changé',
}
