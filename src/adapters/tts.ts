/** Port Audio : @capacitor-community/text-to-speech 8.0.2. Aucune qualification ici. */
import { TextToSpeech } from '@capacitor-community/text-to-speech'

export interface VoiceInfo { index: number; name: string; lang: string; localService: boolean; isDefault: boolean }

export async function listVoices(): Promise<VoiceInfo[]> {
  const { voices } = await TextToSpeech.getSupportedVoices()
  return voices.map((v, index) => ({ index, name: v.voiceURI, lang: v.lang, localService: v.localService, isDefault: v.default }))
}

export async function languages(): Promise<string[]> {
  return (await TextToSpeech.getSupportedLanguages()).languages
}

export async function isSupported(lang: string): Promise<boolean> {
  return (await TextToSpeech.isLanguageSupported({ lang })).supported
}

export async function speak(text: string, voiceIndex?: number) {
  await TextToSpeech.speak({ text, lang: 'zh-CN', rate: 0.9, ...(voiceIndex === undefined ? {} : { voice: voiceIndex }) })
}
