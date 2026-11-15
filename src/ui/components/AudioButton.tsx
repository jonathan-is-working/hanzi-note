import { useState } from 'react'
import { speak } from '../../adapters/tts'
import { Icon } from '../m3/Icon'

/** Écouter (bouton tonal). Pas d'état de vérification (décision D22). */
export function AudioButton({ text, voiceName }: { text: string; voiceName: string | null; status?: unknown }) {
  const [err, setErr] = useState<string | null>(null)
  return (
    <>
      <button className="btn tonal s" onClick={() => speak(text, voiceName).then(() => setErr(null), () => setErr('installez la voix chinoise hors ligne'))}>
        <Icon name="volume_up" />Écouter
      </button>
      {err && <span className="body-s c-error" role="alert">Lecture impossible : {err}</span>}
    </>
  )
}
