import { en, type Messages } from './en'
import { fr } from './fr'

export type Lang = 'en' | 'fr'
export type LangPref = 'system' | Lang
export type Key = keyof Messages
type Params = Record<string, string | number>

const CATALOGS: Record<Lang, Messages> = { en, fr }
const listeners = new Set<() => void>()

export function systemLang(): Lang {
  const nav = typeof navigator === 'undefined' ? '' : navigator.language
  return nav.toLowerCase().startsWith('fr') ? 'fr' : 'en'
}

let current: Lang = systemLang()

export const lang = (): Lang => current
export const locale = (): string => (current === 'fr' ? 'fr-FR' : 'en-US')

export function setLang(pref: LangPref): void {
  const next = pref === 'system' ? systemLang() : pref
  if (typeof document !== 'undefined') document.documentElement.lang = next
  if (next === current) return
  current = next
  listeners.forEach((l) => l())
}

export function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

const isOne = (n: number) => (current === 'fr' ? Math.abs(n) < 2 : n === 1)

/** Translates `key`; `{name}` placeholders are filled from `params`. A numeric `n` selects `key_one` / `key_other`. */
export function t(key: Key | string, params?: Params): string {
  const cat = CATALOGS[current] as Record<string, string>
  let msg: string | undefined
  if (params && typeof params.n === 'number') msg = cat[`${key}_${isOne(params.n) ? 'one' : 'other'}`]
  msg ??= cat[key] ?? (en as Record<string, string>)[key] ?? key
  return params ? msg.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m)) : msg
}

export interface Meanings { meaning_fr: string | null; meaning_en: string | null }

/** Meaning in the interface language, falling back to the other one (tagged when `tag` is set). */
export function meaningOf(e: Meanings, tag = false): string | null {
  const [primary, secondary, code] = current === 'fr' ? [e.meaning_fr, e.meaning_en, 'EN'] : [e.meaning_en, e.meaning_fr, 'FR']
  if (primary) return primary
  if (secondary) return tag ? `${code}: ${secondary}` : secondary
  return null
}

/** Draft field that holds a meaning typed in the interface language. */
export const meaningField = (): 'meaning_fr' | 'meaning_en' => (current === 'fr' ? 'meaning_fr' : 'meaning_en')

export const formatDate = (d: Date, opts: Intl.DateTimeFormatOptions): string => d.toLocaleDateString(locale(), opts)
export const formatDateTime = (d: Date, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }): string => d.toLocaleString(locale(), opts)
