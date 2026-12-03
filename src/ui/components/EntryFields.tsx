import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'
import { lang, t } from '../../i18n'

export interface EntryDraft { simplified: string; traditional: string; pinyin: string; meaning_fr: string; meaning_en: string; notes: string }
export const emptyDraft = (simplified = ''): EntryDraft => ({ simplified, traditional: '', pinyin: '', meaning_fr: '', meaning_en: '', notes: '' })

/** M3 filled fields. Pinyin accepts numbers (xue2) or tone marks (xué). */
export function EntryFields({ draft, onChange, lockSimplified = false }: { draft: EntryDraft; onChange: (d: EntryDraft) => void; lockSimplified?: boolean }) {
  const set = (k: keyof EntryDraft) => (e: { target: { value: string } }) => onChange({ ...draft, [k]: e.target.value })
  const normalized = normalizeUserPinyin(draft.pinyin)
  const opt = (label: string) => t('common.optional', { label })
  // The meaning in the interface language comes first; the other one is optional.
  const fr = <label key="fr" className="field"><span className="body-s">{lang() === 'fr' ? t('field.meaningFr') : opt(t('field.meaningFr'))}</span><textarea rows={2} value={draft.meaning_fr} name="meaning_fr" autoComplete="off" onChange={set('meaning_fr')} /></label>
  const en = <label key="en" className="field"><span className="body-s">{lang() === 'en' ? t('field.meaningEn') : opt(t('field.meaningEn'))}</span><textarea rows={2} value={draft.meaning_en} name="meaning_en" autoComplete="off" onChange={set('meaning_en')} /></label>
  return (
    <div className="fields stack">
      <label className="field"><span className="body-s">{t('field.simplified')}</span><input lang="zh-CN" translate="no" value={draft.simplified} name="simplified" autoComplete="off" onChange={set('simplified')} disabled={lockSimplified} /></label>
      <label className="field"><span className="body-s">{t('field.pinyin')}</span>
        <input value={draft.pinyin} name="pinyin" autoComplete="off" onChange={set('pinyin')} autoCapitalize="off" autoCorrect="off" spellCheck={false} inputMode="text" />
        <small className="body-s">{normalized ? `${toMarked(normalized, ' ')} · ${normalized}` : t('field.pinyinHint')}</small></label>
      {lang() === 'fr' ? [fr, en] : [en, fr]}
      <label className="field"><span className="body-s">{opt(t('field.traditional'))}</span><input lang="zh-TW" translate="no" value={draft.traditional} name="traditional" autoComplete="off" onChange={set('traditional')} /></label>
      <label className="field"><span className="body-s">{opt(t('field.notes'))}</span><textarea rows={2} value={draft.notes} name="notes" autoComplete="off" onChange={set('notes')} /></label>
    </div>
  )
}
