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

/** Full identity of the selected voice, or null if it no longer exists on the device. */
export async function resolveVoice(voiceName: string | null): Promise<{ identity: VoiceIdentity; voice: VoiceInfo } | null> {
  if (!voiceName) return null
  const [voices, engine] = await Promise.all([listVoices(), engineInfo()])
  const voice = voices.find((v) => v.name === voiceName)
  if (!voice) return null
  return { voice, identity: { voice_engine: engine.defaultEngine, voice_id: voice.name, android_locale: voice.lang } }
}

/** Speaks Chinese text with the named voice (index recomputed each time: order may change). */
export async function speak(text: string, voiceName: string | null, rate = 0.85) {
  const voices = voiceName ? await listVoices() : []
  const v = voices.find((x) => x.name === voiceName)
  await TextToSpeech.stop().catch(() => undefined)
  await TextToSpeech.speak({ text, lang: v?.lang ?? 'zh-CN', rate, ...(v ? { voice: v.index } : {}) })
}
