/**
 * Lexicon (FR-DICT-01/02/04, FR-FLOW-01/02). Pure: the dictionary is injected.
 * Rules: whole word first; per-character help is LABELED, never
 * concatenated into a word meaning; no proposal is "correct" by default.
 */
import { t } from '../i18n'
import { searchKey, toneKey } from './pinyin'

export interface DictRow {
  source_id: 'cfdict' | 'cedict'
  source_release: string
  source_entry_id: string
  simplified: string
  traditional: string
  pinyin_numbered: string
  gloss: string
}

export type Confidence = 'dictionary' | 'user' | 'unverified'

/** Proposed (form, reading, meaning) — FR/EN merged for the same form + reading. */
export interface Proposal {
  simplified: string
  traditional: string | null
  pinyin_numbered: string
  meaning_fr: string | null
  meaning_en: string | null
  sources: Array<Pick<DictRow, 'source_id' | 'source_release' | 'source_entry_id'>>
}

export function mergeRows(rows: DictRow[]): Proposal[] {
  const map = new Map<string, Proposal>()
  for (const r of rows) {
    const key = `${r.traditional}|${toneKey(r.pinyin_numbered)}`
    let p = map.get(key)
    if (!p) {
      p = { simplified: r.simplified, traditional: r.traditional === r.simplified ? null : r.traditional, pinyin_numbered: r.pinyin_numbered, meaning_fr: null, meaning_en: null, sources: [] }
      map.set(key, p)
    }
    const field = r.source_id === 'cfdict' ? 'meaning_fr' : 'meaning_en'
    p[field] = p[field] ? `${p[field]} ‖ ${r.gloss}` : r.gloss
    p.sources.push({ source_id: r.source_id, source_release: r.source_release, source_entry_id: r.source_entry_id })
  }
  // Entries with a French meaning first; source order kept otherwise.
  return [...map.values()].sort((a, b) => Number(b.meaning_fr !== null) - Number(a.meaning_fr !== null))
}

export interface Suggestions {
  word: Proposal[]
  /** Per-character help, only for multi-character words. */
  perCharacter: Array<{ character: string; proposals: Proposal[] }>
}

export async function suggest(word: string, lookup: (w: string) => Promise<DictRow[]>): Promise<Suggestions> {
  const w = word.normalize('NFC').trim()
  const chars = [...w]
  const wordRows = await lookup(w)
  const perCharacter = chars.length > 1
    ? await Promise.all([...new Set(chars)].map(async (character) => ({ character, proposals: mergeRows(await lookup(character)) })))
    : []
  return { word: mergeRows(wordRows), perCharacter }
}

/** Provenance stored in entry_revision.source_json (FR-DICT-02). */
export interface SourceInfo {
  confidence: Confidence
  selected_by_user: boolean
  proposal: Proposal | null
  /** Fields edited by the user after picking a proposal. */
  edited_fields: string[]
}

export function sourceFor(proposal: Proposal | null, final: { pinyin: string; meaning_fr: string | null; meaning_en: string | null; traditional: string | null }): SourceInfo {
  if (!proposal) return { confidence: 'user', selected_by_user: true, proposal: null, edited_fields: [] }
  const edited: string[] = []
  if (toneKey(final.pinyin) !== toneKey(proposal.pinyin_numbered)) edited.push('pinyin')
  if ((final.meaning_fr ?? '') !== (proposal.meaning_fr ?? '')) edited.push('meaning_fr')
  if ((final.meaning_en ?? '') !== (proposal.meaning_en ?? '')) edited.push('meaning_en')
  if ((final.traditional ?? '') !== (proposal.traditional ?? '')) edited.push('traditional')
  return { confidence: edited.length ? 'user' : 'dictionary', selected_by_user: true, proposal, edited_fields: edited }
}

/** FR-FLOW-02 duplicate key: form + reading + learner meaning. */
export function duplicateKey(e: { simplified: string; pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null }): string {
  const meaning = (e.meaning_fr ?? e.meaning_en ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
  return `${e.simplified.normalize('NFC')}|${toneKey(e.pinyin_canonical)}|${meaning}`
}

export function hasMeaning(e: { meaning_fr: string | null; meaning_en: string | null }): boolean {
  return Boolean(e.meaning_fr?.trim() || e.meaning_en?.trim())
}

/** Notebook search: hanzi (substring), pinyin (toneless), meaning (substring, case/accent insensitive). */
export function matches(e: { simplified: string; traditional: string | null; pinyin_canonical: string; meaning_fr: string | null; meaning_en: string | null; notes?: string | null }, query: string): boolean {
  const q = query.trim()
  if (!q) return true
  if (e.simplified.includes(q) || e.traditional?.includes(q)) return true
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const pk = searchKey(q)
  if (pk && /^[a-zü]+$/.test(pk) && searchKey(e.pinyin_canonical).includes(pk)) return true
  const fq = fold(q)
  return [e.meaning_fr, e.meaning_en, e.notes].some((m) => m && fold(m).includes(fq))
}

const CJK = /\p{Script=Han}/u

export interface ImportLine {
  lineNo: number
  raw: string
  simplified: string
  pinyinInput: string | null
  meaningInput: string | null
  error: string | null
}

/**
 * Multi-line import (FR-FLOW-02): blank lines dropped, order kept,
 * formats "学生" or "学生 | xue2 sheng5 | étudiant" (| or tab separator).
 * A word is never split into characters.
 */
export function parseImport(text: string): ImportLine[] {
  const out: ImportLine[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.normalize('NFC').trim()
    if (!line) return
    const parts = line.includes('|') || line.includes('\t') ? line.split(/\s*[|\t]\s*/) : [line]
    const simplified = (parts[0] ?? '').replace(/\s+/g, '')
    out.push({
      lineNo: i + 1, raw, simplified,
      pinyinInput: parts[1]?.trim() || null,
      meaningInput: parts.slice(2).join(' | ').trim() || null,
      error: !CJK.test(simplified) ? t('lexicon.noChinese') : null,
    })
  })
  return out
}
