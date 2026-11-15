import type { NewEntry } from '../adapters/db'
import { sourceFor, type Proposal } from '../domain/lexicon'
import { normalizeUserPinyin } from '../domain/pinyin'
import type { EntryDraft } from './components/EntryFields'

export const draftFromProposal = (word: string, p: Proposal | null, keepNotes = ''): EntryDraft => ({
  simplified: word || p?.simplified || '', traditional: p?.traditional ?? '', pinyin: p?.pinyin_numbered ?? '', meaning_fr: p?.meaning_fr ?? '', meaning_en: p?.meaning_en ?? '', notes: keepNotes,
})

const orNull = (s: string) => (s.trim() ? s.trim() : null)

/** Brouillon → ligne entry_revision avec provenance FR-DICT-02. */
export function toNewEntry(d: EntryDraft, proposal: Proposal | null, theme: string | null = null): NewEntry {
  const pinyin = normalizeUserPinyin(d.pinyin)
  const final = { pinyin, meaning_fr: orNull(d.meaning_fr), meaning_en: orNull(d.meaning_en), traditional: orNull(d.traditional) }
  return {
    simplified: d.simplified.normalize('NFC').replace(/\s+/g, ''), traditional: final.traditional, pinyin_canonical: pinyin,
    meaning_fr: final.meaning_fr, meaning_en: final.meaning_en, notes: orNull(d.notes),
    source_json: JSON.stringify(sourceFor(proposal, final)),
    ...(theme ? { theme } : {}),
  }
}

export function draftProblems(d: EntryDraft): string[] {
  const p: string[] = []
  if (!/\p{Script=Han}/u.test(d.simplified)) p.push('Saisissez le mot en caractères chinois.')
  if (!d.pinyin.trim()) p.push('Ajoutez le pinyin.')
  return p
}
