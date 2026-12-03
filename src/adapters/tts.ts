/** Audio port: @capacitor-community/text-to-speech 8.0.2 + engine identity (local TtsInfo plugin). */
import { registerPlugin } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import type { VoiceIdentity } from '../domain/audio'

export interface VoiceInfo { index: number; name: string; lang: string; localService: boolean; isDefault: boolean }

const TtsInfo = registerPlugin<{ getEngineInfo(): Promise<{ defaultEngine: string; engines: Array<{ name: string; label: string }> }> }>('TtsInfo')

/**
 * Right after install, plugin 8.0.2 throws a NullPointerException
 * (tts.getVoices() == null) until the engine is initialized → retry.
 */
export async function listVoices(attempts = 8): Promise<VoiceInfo[]> {
  let voices: Awaited<ReturnType<typeof TextToSpeech.getSupportedVoices>>['voices'] = []
  for (let i = 0; ; i++) {
    try { voices = (await TextToSpeech.getSupportedVoices()).voices; break }
    catch (e) { if (i >= attempts - 1) throw e; await new Promise((r) => setTimeout(r, 400 * (i + 1))) }
  }
  return voices.map((v, index) => ({ index, name: v.voiceURI, lang: v.lang, localService: v.localService, isDefault: v.default }))
}

export const isChinese = (lang: string) => /^(zh|cmn)([-_]|$)/i.test(lang) && !/yue|hk|tw/i.test(lang)

export async function languages(): Promise<string[]> {
  return (await TextToSpeech.getSupportedLanguages()).languages
}

export async function isSupported(lang: string): Promise<boolean> {
  return (await TextToSpeech.isLanguageSupported({ lang })).supported
}

export async function engineInfo() {
  return TtsInfo.getEngineInfo()
}

/** Default Mandarin voice when none is selected: mainland Chinese, engine default first, then offline. */
export function defaultChineseVoice(voices: VoiceInfo[]): VoiceInfo | null {
  const zh = voices.filter((v) => isChinese(v.lang))
  const rank = (v: VoiceInfo) => (/cn/i.test(v.lang) ? 4 : 0) + (v.isDefault ? 2 : 0) + (v.localService ? 1 : 0)
  return zh.sort((a, b) => rank(b) - rank(a))[0] ?? null
}

const pickVoice = (voices: VoiceInfo[], voiceName: string | null) =>
  (voiceName ? voices.find((v) => v.name === voiceName) : undefined) ?? defaultChineseVoice(voices)

/** Full identity of the selected voice (or of the default Chinese voice), null if the device has none. */
export async function resolveVoice(voiceName: string | null): Promise<{ identity: VoiceIdentity; voice: VoiceInfo } | null> {
  const [voices, engine] = await Promise.all([listVoices(), engineInfo()])
  const voice = pickVoice(voices, voiceName)
  if (!voice) return null
  return { voice, identity: { voice_engine: engine.defaultEngine, voice_id: voice.name, android_locale: voice.lang } }
}

/** Speaks Chinese text with the named voice (index recomputed each time: order may change). */
export async function speak(text: string, voiceName: string | null, rate = 0.85) {
  const v = pickVoice(await listVoices().catch(() => []), voiceName)
  await TextToSpeech.stop().catch(() => undefined)
  await TextToSpeech.speak({ text, lang: v?.lang ?? 'zh-CN', rate, ...(v ? { voice: v.index } : {}) })
}
