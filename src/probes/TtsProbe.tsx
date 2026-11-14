import { useState } from 'react'
import { isSupported, languages, listVoices, speak, type VoiceInfo } from '../adapters/tts'
import { log } from './log'

/** P3 / SP-B (inventaire seulement) : rien n'est « vérifié » ici. */
const WORDS = ['学生', '行', '银行', '长大', '重庆', '一个', '不是', '你好', '了', '谢谢']

export function TtsProbe() {
  const [voices, setVoices] = useState<VoiceInfo[]>([])
  const [voice, setVoice] = useState<number | undefined>(undefined)

  const inventory = async () => {
    try {
      const langs = await languages()
      const zh = await isSupported('zh-CN')
      const all = await listVoices()
      const chinese = all.filter((v) => /^(zh|cmn|yue)/i.test(v.lang))
      setVoices(chinese)
      log('P3', 'INFO', 'inventaire TTS', { zhCNSupported: zh, languagesCount: langs.length, zhLanguages: langs.filter((l) => /^(zh|cmn|yue)/i.test(l)), voicesTotal: all.length, chineseVoices: chinese })
    } catch (e) {
      log('P3', 'FAIL', 'inventaire impossible', String(e))
    }
  }
  const say = async (w: string) => {
    try { await speak(w, voice); log('P3', 'MANUAL', `lu : ${w}`, { voice: voice === undefined ? 'défaut' : voices.find((v) => v.index === voice)?.name }) }
    catch (e) { log('P3', 'FAIL', `lecture ${w}`, String(e)) }
  }

  return (
    <section>
      <h2>P3 · TTS (inventaire, non qualifié)</h2>
      <button onClick={inventory}>Inventaire des voix</button>
      {voices.length > 0 && (
        <select value={voice ?? ''} onChange={(e) => setVoice(e.target.value === '' ? undefined : Number(e.target.value))}>
          <option value="">voix par défaut</option>
          {voices.map((v) => <option key={v.index} value={v.index}>{v.name} · {v.lang} · {v.localService ? 'locale' : 'réseau'}</option>)}
        </select>
      )}
      <div className="row">{WORDS.map((w) => <button key={w} onClick={() => say(w)}>{w}</button>)}</div>
      <p className="status">Badge : prononciation non vérifiée</p>
    </section>
  )
}
