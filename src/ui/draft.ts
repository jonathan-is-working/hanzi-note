import type { NewEntry } from '../adapters/db'
import { sourceFor, type Proposal } from '../domain/lexicon'
import { normalizeUserPinyin } from '../domain/pinyin'
import type { EntryDraft } from './components/EntryFields'

export const draftFromProposal = (word: string, p: Proposal | null, keepNotes = ''): EntryDraft => ({
  simplified: word, traditional: p?.traditional ?? '', pinyin: p?.pinyin_numbered ?? '', meaning_fr: p?.meaning_fr ?? '', meaning_en: p?.meaning_en ?? '', notes: keepNotes,
})

const orNull = (s: string) => (s.trim() ? s.trim() : null)

/** Brouillon → ligne entry_revision avec provenance FR-DICT-02. */
export function toNewEntry(d: EntryDraft, proposal: Proposal | null): NewEntry {
  const pinyin = normalizeUserPinyin(d.pinyin)
  const final = { pinyin, meaning_fr: orNull(d.meaning_fr), meaning_en: orNull(d.meaning_en), traditional: orNull(d.traditional) }
  return {
    simplified: d.simplified.normalize('NFC').replace(/\s+/g, ''), traditional: final.traditional, pinyin_canonical: pinyin,
    meaning_fr: final.meaning_fr, meaning_en: final.meaning_en, notes: orNull(d.notes),
    source_json: JSON.stringify(sourceFor(proposal, final)),
  }
}

export function draftProblems(d: EntryDraft): string[] {
  const p: string[] = []
  if (!/\p{Script=Han}/u.test(d.simplified)) p.push('Le champ chinois doit contenir au moins un caractère chinois.')
  if (!d.pinyin.trim()) p.push('Pinyin manquant (requis pour les exercices d’écriture et d’écoute).')
  if (!d.meaning_fr.trim() && !d.meaning_en.trim()) p.push('Sans sens, l’entrée est gardée mais aucune épreuve ne sera proposée (contenu bloqué).')
  return p
}
