import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'

export interface EntryDraft { simplified: string; traditional: string; pinyin: string; meaning_fr: string; meaning_en: string; notes: string }
export const emptyDraft = (simplified = ''): EntryDraft => ({ simplified, traditional: '', pinyin: '', meaning_fr: '', meaning_en: '', notes: '' })

/** Champs remplis M3. Le pinyin accepte numéros (xue2) ou diacritiques (xué). */
export function EntryFields({ draft, onChange, lockSimplified = false }: { draft: EntryDraft; onChange: (d: EntryDraft) => void; lockSimplified?: boolean }) {
  const set = (k: keyof EntryDraft) => (e: { target: { value: string } }) => onChange({ ...draft, [k]: e.target.value })
  const normalized = normalizeUserPinyin(draft.pinyin)
  return (
    <div className="fields stack">
      <label className="field"><span className="body-s">Chinois (simplifié)</span><input lang="zh-CN" translate="no" value={draft.simplified} name="simplified" autoComplete="off" onChange={set('simplified')} disabled={lockSimplified} /></label>
      <label className="field"><span className="body-s">Pinyin</span>
        <input value={draft.pinyin} name="pinyin" autoComplete="off" onChange={set('pinyin')} autoCapitalize="off" autoCorrect="off" spellCheck={false} inputMode="text" />
        <small className="body-s">{normalized ? `${toMarked(normalized, ' ')} · ${normalized}` : 'Exemple : xue2 sheng5 ou xuésheng'}</small></label>
      <label className="field"><span className="body-s">Sens en français</span><textarea rows={2} value={draft.meaning_fr} name="meaning_fr" autoComplete="off" onChange={set('meaning_fr')} /></label>
      <label className="field"><span className="body-s">Sens en anglais (facultatif)</span><textarea rows={2} value={draft.meaning_en} name="meaning_en" autoComplete="off" onChange={set('meaning_en')} /></label>
      <label className="field"><span className="body-s">Traditionnel (facultatif)</span><input lang="zh-TW" translate="no" value={draft.traditional} name="traditional" autoComplete="off" onChange={set('traditional')} /></label>
      <label className="field"><span className="body-s">Notes (facultatif)</span><textarea rows={2} value={draft.notes} name="notes" autoComplete="off" onChange={set('notes')} /></label>
    </div>
  )
}
