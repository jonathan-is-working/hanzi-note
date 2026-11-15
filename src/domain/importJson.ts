/**
 * Format d'import JSON « hanzinote-words » v1 (voir docs/FORMAT_IMPORT.md) :
 * { "format": "hanzinote-words", "version": 1, "theme": "…", "words": [ { "hanzi"?, "pinyin"?, "translation"? } ] }
 * Chaque mot donne au moins un des trois champs ; les manquants sont complétés par le dictionnaire.
 */
export interface JsonWord { hanzi: string | null; pinyin: string | null; translation: string | null }
export interface WordList { theme: string | null; words: JsonWord[] }
export type ParseResult = { ok: true; list: WordList; warnings: string[] } | { ok: false; errors: string[] }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.normalize('NFC').trim() : null)
const HAN = /\p{Script=Han}/u

export function parseWordsJson(text: string): ParseResult {
  let data: unknown
  try { data = JSON.parse(text) } catch (e) { return { ok: false, errors: [`JSON illisible : ${(e as Error).message}`] } }
  if (Array.isArray(data)) data = { format: 'hanzinote-words', version: 1, words: data }
  if (typeof data !== 'object' || data === null) return { ok: false, errors: ['La racine doit être un objet'] }
  const d = data as Record<string, unknown>
  const errors: string[] = []
  if (d.format !== undefined && d.format !== 'hanzinote-words') errors.push('« format » doit valoir "hanzinote-words"')
  if (d.version !== undefined && d.version !== 1) errors.push('« version » non prise en charge (attendu : 1)')
  if (!Array.isArray(d.words)) errors.push('« words » doit être une liste')
  if (errors.length) return { ok: false, errors }
  const warnings: string[] = []
  const words: JsonWord[] = []
  ;(d.words as unknown[]).forEach((w, i) => {
    const o = (typeof w === 'string' ? { hanzi: w } : w) as Record<string, unknown> | null
    if (!o || typeof o !== 'object') { warnings.push(`mot ${i + 1} ignoré : format invalide`); return }
    const word: JsonWord = { hanzi: str(o.hanzi), pinyin: str(o.pinyin), translation: str(o.translation) }
    if (!word.hanzi && !word.pinyin && !word.translation) { warnings.push(`mot ${i + 1} ignoré : aucun champ`); return }
    if (word.hanzi && !HAN.test(word.hanzi)) { warnings.push(`mot ${i + 1} : « hanzi » sans caractère chinois, ignoré`); word.hanzi = null; if (!word.pinyin && !word.translation) return }
    words.push(word)
  })
  if (!words.length) return { ok: false, errors: ['Aucun mot exploitable', ...warnings] }
  return { ok: true, list: { theme: str(d.theme), words }, warnings }
}
