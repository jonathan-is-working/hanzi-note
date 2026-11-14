import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'

export interface EntryDraft { simplified: string; traditional: string; pinyin: string; meaning_fr: string; meaning_en: string; notes: string }
export const emptyDraft = (simplified = ''): EntryDraft => ({ simplified, traditional: '', pinyin: '', meaning_fr: '', meaning_en: '', notes: '' })

/** Champs éditables d'une entrée. Le pinyin accepte numéros (xue2) ou diacritiques (xué). */
export function EntryFields({ draft, onChange, lockSimplified = false }: { draft: EntryDraft; onChange: (d: EntryDraft) => void; lockSimplified?: boolean }) {
  const set = (k: keyof EntryDraft) => (e: { target: { value: string } }) => onChange({ ...draft, [k]: e.target.value })
  const normalized = normalizeUserPinyin(draft.pinyin)
  return (
    <div className="fields">
      <label>Chinois (simplifié)<input lang="zh-CN" value={draft.simplified} onChange={set('simplified')} disabled={lockSimplified} /></label>
      <label>Pinyin <span className="muted small">{normalized ? `→ ${toMarked(normalized, ' ')} (${normalized})` : 'ex. xue2 sheng5 ou xuésheng'}</span>
        <input value={draft.pinyin} onChange={set('pinyin')} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
      <label>Sens (français)<textarea rows={2} value={draft.meaning_fr} onChange={set('meaning_fr')} /></label>
      <label>Sens (anglais, facultatif)<textarea rows={2} value={draft.meaning_en} onChange={set('meaning_en')} /></label>
      <label>Traditionnel (facultatif)<input lang="zh-TW" value={draft.traditional} onChange={set('traditional')} /></label>
      <label>Notes (facultatif)<textarea rows={2} value={draft.notes} onChange={set('notes')} /></label>
    </div>
  )
}
