import type { Proposal, Suggestions } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'
import { Icon } from '../m3/Icon'

const srcLabel = (p: Proposal) => [...new Set(p.sources.map((s) => (s.source_id === 'cfdict' ? `CFDICT ${s.source_release}` : `CC-CEDICT ${s.source_release.slice(0, 10)}`)))].join(' + ')

/** Choix unique parmi les couples (forme, pinyin, sens) du MOT COMPLET : liste segmentée à boutons radio. */
export function ProposalList({ s, selected, onSelect }: { s: Suggestions; selected: Proposal | null; onSelect: (p: Proposal | null) => void }) {
  return (
    <fieldset className="section" style={{ border: 'none', padding: 0 }}>
      <legend className="title-s on-variant" style={{ padding: '0 4px 8px' }}>Propositions pour le mot complet · à vérifier</legend>
      {s.word.length === 0 && <p className="note body-m"><Icon name="info" size={20} />Aucune entrée de dictionnaire pour ce mot : saisissez-le ci-dessous.</p>}
      <div className="list" role="radiogroup">
        {s.word.map((p, i) => (
          <label key={i} className="item proposal check-row">
            <input type="radio" name="proposal" checked={selected === p} onChange={() => onSelect(p)} />
            <span className="grow">
              <span className="body-l">{toMarked(p.pinyin_numbered, ' ')} {p.traditional && <span className="on-variant" lang="zh-TW" translate="no">{p.traditional}</span>}</span>
              <span className="body-m">{p.meaning_fr ?? <i className="on-variant">pas de sens français</i>}</span>
              {p.meaning_en && <span className="body-s on-variant">EN : {p.meaning_en}</span>}
              <span className="body-s on-variant">{srcLabel(p)}</span>
            </span>
          </label>
        ))}
        <label className="item proposal check-row">
          <input type="radio" name="proposal" checked={selected === null} onChange={() => onSelect(null)} />
          <span className="grow body-l">Saisie manuelle</span>
        </label>
      </div>
      {s.perCharacter.length > 0 && (
        <details>
          <summary className="label-l c-primary"><Icon name="info" size={20} />Aide caractère par caractère (ne constitue pas le sens du mot)</summary>
          <div className="stack body-m" style={{ padding: '0 4px' }}>
            {s.perCharacter.map((c) => (
              <div key={c.character}><span className="hz-m" lang="zh-CN" translate="no">{c.character}</span>{' '}
                {c.proposals.length ? c.proposals.map((p) => `${toMarked(p.pinyin_numbered)} : ${(p.meaning_fr ?? p.meaning_en ?? '').slice(0, 60)}`).join(' · ') : <i>inconnu</i>}</div>
            ))}
          </div>
        </details>
      )}
    </fieldset>
  )
}
