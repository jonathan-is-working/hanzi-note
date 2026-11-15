import { useMemo, useState } from 'react'
import { now } from '../../app/clock'
import { matches } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

/** FR-FLOW-03 : consultation et recherche hanzi / pinyin / sens. Action principale : FAB étendu. */
export function NotebookScreen() {
  const { snap, push } = useApp()
  const [q, setQ] = useState('')
  const [theme, setTheme] = useState<string | null>(null)
  const themes = useMemo(() => [...new Set((snap?.entries ?? []).map((e) => e.theme).filter((t): t is string => !!t))].sort(), [snap])
  const list = useMemo(() => (snap?.entries ?? []).filter((e) => (!theme || e.theme === theme) && matches(e, q)), [snap, q, theme])
  const due = useMemo(() => {
    const t = now().getTime()
    return new Set((snap?.states ?? []).filter((s) => s.availability === 'active' && s.due_at_utc && Date.parse(s.due_at_utc) <= t).map((s) => s.entry_revision_id))
  }, [snap])

  return (
    <>
      <TopBar title="Carnet" large actions={
        <button className="icon-btn" aria-label="Importer une liste" onClick={() => push({ name: 'import' })}><Icon name="playlist_add" /></button>
      } />
      <main className="page screen-enter" style={{ paddingBottom: 'calc(var(--nav-height) + var(--safe-bottom) + 96px)' }}>
        <label className="search">
          <Icon name="search" />
          <input type="search" name="q" autoComplete="off" spellCheck={false} placeholder="汉字, pinyin ou sens…" aria-label="Rechercher dans le carnet" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button className="icon-btn" aria-label="Effacer la recherche" onClick={() => setQ('')}><Icon name="close" /></button>}
        </label>
        {themes.length > 0 && (
          <div className="chips scroll" role="group" aria-label="Thème">
            <button className="chip" aria-pressed={theme === null} onClick={() => setTheme(null)}>Tous</button>
            {themes.map((t) => <button key={t} className="chip" aria-pressed={theme === t} onClick={() => setTheme(theme === t ? null : t)}>{t}</button>)}
          </div>
        )}
        <p className="body-s on-variant" style={{ margin: '12px 4px' }} aria-live="polite">{snap ? `${list.length} / ${snap.entries.length} entrées` : ''}</p>

        {snap && snap.entries.length === 0 && (
          <div className="empty">
            <Icon name="book" size={40} />
            <p className="title-m" style={{ margin: 0 }}>Aucun mot pour l’instant</p>
            <p className="body-m" style={{ margin: 0 }}>Ajoutez un mot ou importez la liste de votre cours.</p>
            <button className="btn tonal s" onClick={() => push({ name: 'import' })}><Icon name="playlist_add" />Importer une liste</button>
          </div>
        )}
        {snap && snap.entries.length > 0 && list.length === 0 && <p className="empty body-m">Aucun résultat pour « {q} ».</p>}

        <ul className="list entries">
          {list.map((e) => (
            <li key={e.id}>
              <button className="item two entry-row" onClick={() => push({ name: 'entry', id: e.id })}>
                <span className="hz hz-m" lang="zh-CN" translate="no">{e.simplified}</span>
                <span className="grow">
                  <span className="body-l">{toMarked(e.pinyin_canonical, ' ')}</span>
                  <span className="body-m supporting ellipsis">{e.meaning_fr ?? (e.meaning_en ? `EN : ${e.meaning_en}` : 'sens à définir')}</span>
                </span>
                {due.has(e.id) && <span className="due-badge label-m">dû</span>}
              </button>
            </li>
          ))}
        </ul>
      </main>
      <button className="fab" onClick={() => push({ name: 'add' })}><Icon name="add" />Ajouter un mot</button>
    </>
  )
}
