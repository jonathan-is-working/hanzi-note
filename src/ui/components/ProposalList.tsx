import type { Proposal, Suggestions } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'

const srcLabel = (p: Proposal) => [...new Set(p.sources.map((s) => (s.source_id === 'cfdict' ? `CFDICT ${s.source_release}` : `CC-CEDICT ${s.source_release.slice(0, 10)}`)))].join(' + ')

/** Couples (forme, pinyin, sens) proposés pour le MOT COMPLET ; aide par caractère séparée et étiquetée. */
export function ProposalList({ s, selected, onSelect }: { s: Suggestions; selected: Proposal | null; onSelect: (p: Proposal | null) => void }) {
  return (
    <div className="proposals">
      <h3>Propositions pour le mot complet <span className="muted small">— à vérifier</span></h3>
      {s.word.length === 0 && <p className="note">Aucune entrée de dictionnaire pour ce mot. Saisie manuelle ci-dessous.</p>}
      {s.word.map((p, i) => (
        <label key={i} className={`proposal ${selected === p ? 'on' : ''}`}>
          <input type="radio" name="proposal" checked={selected === p} onChange={() => onSelect(p)} />
          <span><b>{toMarked(p.pinyin_numbered, ' ')}</b> {p.traditional && <span className="muted">({p.traditional})</span>}
            <br />{p.meaning_fr ?? <i className="muted">pas de sens français</i>}
            {p.meaning_en && <><br /><span className="muted small">EN : {p.meaning_en}</span></>}
            <br /><span className="muted small">{srcLabel(p)}</span></span>
        </label>
      ))}
      <label className={`proposal ${selected === null ? 'on' : ''}`}>
        <input type="radio" name="proposal" checked={selected === null} onChange={() => onSelect(null)} /> <span>Saisie manuelle</span>
      </label>
      {s.perCharacter.length > 0 && (
        <details className="perchar">
          <summary>Aide caractère par caractère (ne constitue pas le sens du mot)</summary>
          {s.perCharacter.map((c) => (
            <div key={c.character}><b className="hz-s">{c.character}</b> {c.proposals.length ? c.proposals.map((p) => `${toMarked(p.pinyin_numbered)} : ${(p.meaning_fr ?? p.meaning_en ?? '').slice(0, 60)}`).join(' · ') : <i>inconnu</i>}</div>
          ))}
        </details>
      )}
    </div>
  )
}
