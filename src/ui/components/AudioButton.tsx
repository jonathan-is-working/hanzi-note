import { useState } from 'react'
import { speak } from '../../adapters/tts'
import { t } from '../../i18n'
import { Icon } from '../m3/Icon'

/** Listen (tonal button). No verification state (D22). */
export function AudioButton({ text, voiceName }: { text: string; voiceName: string | null; status?: unknown }) {
  const [err, setErr] = useState<string | null>(null)
  return (
    <>
      <button className="btn tonal s" onClick={() => speak(text, voiceName).then(() => setErr(null), () => setErr(t('audio.error')))}>
        <Icon name="volume_up" />{t('common.listen')}
      </button>
      {err && <span className="body-s c-error" role="alert">{err}</span>}
    </>
  )
}
