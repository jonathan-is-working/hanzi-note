/** Port Audio : @capacitor-community/text-to-speech 8.0.2 + identité moteur (plugin local TtsInfo). */
import { registerPlugin } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import type { VoiceIdentity } from '../domain/audio'

export interface VoiceInfo { index: number; name: string; lang: string; localService: boolean; isDefault: boolean }

const TtsInfo = registerPlugin<{ getEngineInfo(): Promise<{ defaultEngine: string; engines: Array<{ name: string; label: string }> }> }>('TtsInfo')

/**
 * Constat M5 : juste après l'installation, le plugin 8.0.2 lève une NullPointerException
 * (tts.getVoices() == null) tant que le moteur n'est pas initialisé → on réessaie.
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

/** Identité complète de la voix choisie, ou null si elle n'existe plus sur l'appareil. */
export async function resolveVoice(voiceName: string | null): Promise<{ identity: VoiceIdentity; voice: VoiceInfo } | null> {
  if (!voiceName) return null
  const [voices, engine] = await Promise.all([listVoices(), engineInfo()])
  const voice = voices.find((v) => v.name === voiceName)
  if (!voice) return null
  return { voice, identity: { voice_engine: engine.defaultEngine, voice_id: voice.name, android_locale: voice.lang } }
}

/** Lit le texte chinois avec la voix nommée (index recalculé à chaque fois : l'ordre peut changer). */
export async function speak(text: string, voiceName: string | null, rate = 0.85) {
  const voices = voiceName ? await listVoices() : []
  const v = voices.find((x) => x.name === voiceName)
  await TextToSpeech.stop().catch(() => undefined)
  await TextToSpeech.speak({ text, lang: v?.lang ?? 'zh-CN', rate, ...(v ? { voice: v.index } : {}) })
}
