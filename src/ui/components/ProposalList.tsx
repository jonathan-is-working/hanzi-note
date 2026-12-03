import type { Proposal, Suggestions } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'
import { lang, meaningOf, t } from '../../i18n'
import { Icon } from '../m3/Icon'

/** Single choice among (form, pinyin, meaning) of the WHOLE WORD: segmented radio list. */
export function ProposalList({ s, selected, onSelect }: { s: Suggestions; selected: Proposal | null; onSelect: (p: Proposal | null) => void }) {
  return (
    <fieldset className="section" style={{ border: 'none', padding: 0 }}>
      <legend className="title-s on-variant" style={{ padding: '0 4px 8px' }}>{t('proposals.title')}</legend>
      {s.word.length === 0 && <p className="note body-m"><Icon name="info" size={20} />{t('proposals.notFound')}</p>}
      <div className="list" role="radiogroup">
        {s.word.map((p, i) => (
          <label key={i} className="item proposal check-row">
            <input type="radio" name="proposal" checked={selected === p} onChange={() => onSelect(p)} />
            <span className="grow">
              <span className="body-l">{toMarked(p.pinyin_numbered, ' ')} {p.traditional && <span className="on-variant" lang="zh-TW" translate="no">{p.traditional}</span>}</span>
              <span className="body-m">{(lang() === 'fr' ? p.meaning_fr : p.meaning_en) ?? <i className="on-variant">{t('proposals.noMeaning')}</i>}</span>
              {(lang() === 'fr' ? p.meaning_en : p.meaning_fr) && <span className="body-s on-variant">{lang() === 'fr' ? 'EN' : 'FR'}: {lang() === 'fr' ? p.meaning_en : p.meaning_fr}</span>}
            </span>
          </label>
        ))}
        <label className="item proposal check-row">
          <input type="radio" name="proposal" checked={selected === null} onChange={() => onSelect(null)} />
          <span className="grow body-l">{t('proposals.manual')}</span>
        </label>
      </div>
      {s.perCharacter.length > 0 && (
        <details>
          <summary className="label-l c-primary"><Icon name="info" size={20} />{t('proposals.perChar')}</summary>
          <div className="stack body-m" style={{ padding: '0 4px' }}>
            {s.perCharacter.map((c) => (
              <div key={c.character}><span className="hz-m" lang="zh-CN" translate="no">{c.character}</span>{' '}
                {c.proposals.length ? c.proposals.map((p) => `${toMarked(p.pinyin_numbered)} : ${(meaningOf(p) ?? '').slice(0, 60)}`).join(' · ') : <i>{t('proposals.unknown')}</i>}</div>
            ))}
          </div>
        </details>
      )}
    </fieldset>
  )
}
