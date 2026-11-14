import { useMemo, useState } from 'react'
import { matches } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'
import { useApp } from '../AppContext'

/** FR-FLOW-03 : consultation et recherche hanzi / pinyin / sens. */
export function NotebookScreen() {
  const { snap, push } = useApp()
  const [q, setQ] = useState('')
  const list = useMemo(() => (snap?.entries ?? []).filter((e) => matches(e, q)), [snap, q])
  if (!snap) return <p className="muted">Chargement…</p>
  return (
    <section>
      <div className="row">
        <button className="primary" onClick={() => push({ name: 'add' })}>＋ Ajouter</button>
        <button onClick={() => push({ name: 'import' })}>Importer une liste</button>
      </div>
      <input className="search" type="search" placeholder="Rechercher (汉字, pinyin, sens)" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="muted small">{list.length} / {snap.entries.length} entrées</p>
      <ul className="entries">
        {list.map((e) => (
          <li key={e.id} onClick={() => push({ name: 'entry', id: e.id })}>
            <span className="hz">{e.simplified}</span>
            <span className="py">{toMarked(e.pinyin_canonical, ' ')}</span>
            <span className="mn">{e.meaning_fr ?? (e.meaning_en ? `EN : ${e.meaning_en}` : <i>sens à définir</i>)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
