/**
 * "hanzinote-words" v1 JSON import format:
 * { "format": "hanzinote-words", "version": 1, "theme": "…", "words": [ { "hanzi"?, "pinyin"?, "translation"?, "theme"? } ] }
 * Each word provides at least one of hanzi/pinyin/translation; the dictionary fills in the rest.
 * A word's own "theme" wins over the file-level one, so a single file can hold several themes.
 */
import { t } from '../i18n'
export interface JsonWord { hanzi: string | null; pinyin: string | null; translation: string | null; theme?: string }
export interface WordList { theme: string | null; words: JsonWord[] }
export type ParseResult = { ok: true; list: WordList; warnings: string[] } | { ok: false; errors: string[] }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.normalize('NFC').trim() : null)
const HAN = /\p{Script=Han}/u

export function parseWordsJson(text: string): ParseResult {
  let data: unknown
  try { data = JSON.parse(text) } catch (e) { return { ok: false, errors: [t('json.unreadable', { error: (e as Error).message })] } }
  if (Array.isArray(data)) data = { format: 'hanzinote-words', version: 1, words: data }
  if (typeof data !== 'object' || data === null) return { ok: false, errors: [t('json.rootObject')] }
  const d = data as Record<string, unknown>
  const errors: string[] = []
  if (d.format !== undefined && d.format !== 'hanzinote-words') errors.push(t('json.format'))
  if (d.version !== undefined && d.version !== 1) errors.push(t('json.version'))
  if (!Array.isArray(d.words)) errors.push(t('json.words'))
  if (errors.length) return { ok: false, errors }
  const warnings: string[] = []
  const words: JsonWord[] = []
  ;(d.words as unknown[]).forEach((w, i) => {
    const o = (typeof w === 'string' ? { hanzi: w } : w) as Record<string, unknown> | null
    if (!o || typeof o !== 'object') { warnings.push(t('json.wordInvalid', { n: i + 1 })); return }
    const word: JsonWord = { hanzi: str(o.hanzi), pinyin: str(o.pinyin), translation: str(o.translation) }
    const theme = str(o.theme)
    if (theme) word.theme = theme
    if (!word.hanzi && !word.pinyin && !word.translation) { warnings.push(t('json.wordEmpty', { n: i + 1 })); return }
    if (word.hanzi && !HAN.test(word.hanzi)) { warnings.push(t('json.wordNoHan', { n: i + 1 })); word.hanzi = null; if (!word.pinyin && !word.translation) return }
    words.push(word)
  })
  if (!words.length) return { ok: false, errors: [t('json.noWords'), ...warnings] }
  return { ok: true, list: { theme: str(d.theme), words }, warnings }
}
