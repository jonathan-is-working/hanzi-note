import { useMemo, useState } from 'react'
import { now } from '../../app/clock'
import { matches } from '../../domain/lexicon'
import { toMarked } from '../../domain/pinyin'
import { meaningOf, t } from '../../i18n'
import { countThemes, ThemeSelect, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

/** FR-FLOW-03: browse and search by hanzi / pinyin / meaning. Primary action: extended FAB. */
export function NotebookScreen() {
  const { snap, push } = useApp()
  const [q, setQ] = useState('')
  const [theme, setTheme] = useState<string | null>(null)
  const themes = useMemo(() => countThemes(snap?.entries ?? []), [snap])
  const list = useMemo(() => (snap?.entries ?? []).filter((e) => (!theme || e.theme === theme) && matches(e, q)), [snap, q, theme])
  const due = useMemo(() => {
    const t = now().getTime()
    return new Set((snap?.states ?? []).filter((s) => s.availability === 'active' && s.due_at_utc && Date.parse(s.due_at_utc) <= t).map((s) => s.entry_revision_id))
  }, [snap])

  return (
    <>
      <TopBar title={t('notebook.title')} large actions={
        <button className="icon-btn" aria-label={t('action.importList')} onClick={() => push({ name: 'import' })}><Icon name="playlist_add" /></button>
      } />
      <main className="page screen-enter" style={{ paddingBottom: 'calc(var(--nav-height) + var(--safe-bottom) + 96px)' }}>
        <div className="notebook-filters">
          <label className="search">
            <Icon name="search" />
            <input type="search" name="q" autoComplete="off" spellCheck={false} placeholder={t('notebook.searchPlaceholder')} aria-label={t('notebook.searchLabel')} value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <button className="icon-btn" aria-label={t('notebook.clearSearch')} onClick={() => setQ('')}><Icon name="close" /></button>}
          </label>
          <ThemeSelect themes={themes} total={snap?.entries.length ?? 0} value={theme} onChange={setTheme} label={t('notebook.themeFilter')} />
        </div>
        <p className="body-s on-variant" style={{ margin: '12px 4px' }} aria-live="polite">{snap ? t('notebook.count', { shown: list.length, total: snap.entries.length }) : ''}</p>

        {snap && snap.entries.length === 0 && (
          <div className="empty">
            <Icon name="book" size={40} />
            <p className="title-m" style={{ margin: 0 }}>{t('notebook.emptyTitle')}</p>
            <p className="body-m" style={{ margin: 0 }}>{t('notebook.emptyBody')}</p>
            <button className="btn tonal s" onClick={() => push({ name: 'import' })}><Icon name="playlist_add" />{t('action.importList')}</button>
          </div>
        )}
        {snap && snap.entries.length > 0 && list.length === 0 && <p className="empty body-m">{t('notebook.noResults', { q })}</p>}

        <ul className="list entries">
          {list.map((e) => (
            <li key={e.id}>
              <button className="item two entry-row" onClick={() => push({ name: 'entry', id: e.id, ids: list.map((x) => x.id) })}>
                <span className="hz hz-m" lang="zh-CN" translate="no">{e.simplified}</span>
                <span className="grow">
                  <span className="body-l">{toMarked(e.pinyin_canonical, ' ')}</span>
                  <span className="body-m supporting ellipsis">{meaningOf(e, true) ?? t('notebook.noMeaning')}</span>
                </span>
                {due.has(e.id) && <span className="due-badge label-m">{t('notebook.due')}</span>}
              </button>
            </li>
          ))}
        </ul>
      </main>
      <button className="fab" onClick={() => push({ name: 'add' })}><Icon name="add" />{t('action.addWord')}</button>
    </>
  )
}
