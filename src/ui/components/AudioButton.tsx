import { useState } from 'react'
import { speak } from '../../adapters/tts'
import { AUDIO_LABELS, type AudioStatus } from '../../domain/audio'
import { Icon } from '../m3/Icon'

const STATUS_ICON = { verified: 'verified', unverified: 'help', stale: 'error', unavailable: 'cancel' } as const

/** Écouter (bouton tonal) + état de qualification en texte ET icône, jamais par la couleur seule (FR-AUDIO-03). */
export function AudioButton({ text, voiceName, status, showBadge = true }: { text: string; voiceName: string | null; status: AudioStatus; showBadge?: boolean }) {
  const [err, setErr] = useState<string | null>(null)
  return (
    <>
      <button className="btn tonal s" onClick={() => speak(text, voiceName).then(() => setErr(null), () => setErr('données de la voix absentes ou réseau requis'))}>
        <Icon name="volume_up" />Écouter
      </button>
      {showBadge && <span className={`status-chip ${status}`}><Icon name={STATUS_ICON[status]} />{AUDIO_LABELS[status]}</span>}
      {err && <span className="body-s c-error" role="alert">Lecture impossible : {err}</span>}
    </>
  )
}

export { STATUS_ICON }
