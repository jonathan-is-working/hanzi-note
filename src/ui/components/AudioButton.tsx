import { useState } from 'react'
import { speak } from '../../adapters/tts'
import { AUDIO_LABELS, type AudioStatus } from '../../domain/audio'

/** Écouter : TTS lisible même non vérifié, avec badge (FR-AUDIO-03). */
export function AudioButton({ text, voiceName, status, showBadge = true }: { text: string; voiceName: string | null; status: AudioStatus; showBadge?: boolean }) {
  const [err, setErr] = useState<string | null>(null)
  return (
    <span className="audio">
      <button onClick={() => speak(text, voiceName).then(() => setErr(null), (e: unknown) => setErr(String(e)))}>🔊 Écouter</button>
      {showBadge && <span className={`badge ${status}`}>{AUDIO_LABELS[status]}</span>}
      {err && <span className="warn small">Lecture impossible : {err}</span>}
    </span>
  )
}
