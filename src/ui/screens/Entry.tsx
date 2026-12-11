import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import * as db from '../../adapters/db'
import { now } from '../../app/clock'
import { getVoiceName } from '../../app/services'
import type { EntryRevisionRow, SkillStateRow } from '../../domain/backup'
import * as F from '../../domain/fsrs'
import { duplicateKey, hasMeaning, type SourceInfo } from '../../domain/lexicon'
import { toMarked, toneKey } from '../../domain/pinyin'
import { AudioButton } from '../components/AudioButton'
import { EntryFields, type EntryDraft } from '../components/EntryFields'
import { StrokeTrainer } from '../components/StrokeTrainer'
import { toNewEntry } from '../draft'
import { formatDate, meaningOf, t } from '../../i18n'
import { Dialog, TopBar } from '../m3/components'
import { Icon, type IconName } from '../m3/Icon'
import { useApp } from '../AppContext'

const SKILLS: Array<{ id: 'reading' | 'writing' | 'listening'; icon: IconName }> = [
  { id: 'reading', icon: 'visibility' },
  { id: 'writing', icon: 'draw' },
  { id: 'listening', icon: 'hearing' },
]
const STATUSES = new Set(['new', 'learning', 'review', 'relearning'])

function stateLabel(s: SkillStateRow | undefined, e: EntryRevisionRow, audioOk: boolean) {
  if (!hasMeaning(e)) return t('entry.blockedMeaning')
  if (s?.skill === 'listening' && !audioOk) return t('entry.blockedAudio')
  if (!s?.scheduler_card_json) return t('entry.notIntroduced')
  const c = F.deserializeCard(s.scheduler_card_json)
  const due = new Date(s.due_at_utc!)
  const when = due <= now() ? t('entry.dueNow') : t('entry.nextOn', { date: formatDate(due, { day: 'numeric', month: 'short' }) })
  const status = STATUSES.has(c.scheduleStatus) ? t(`status.${c.scheduleStatus}`) : c.scheduleStatus
  return t('entry.stats', { status, reps: c.reps, lapses: c.lapses, when })
}

export function EntryScreen({ id, ids }: { id: string; ids?: string[] }) {
  const { snap, reload, back, toast, replace } = useApp()
  const [entry, setEntry] = useState<EntryRevisionRow | null>(null)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const [editing, setEditing] = useState<EntryDraft | null>(null)
  const [dialog, setDialog] = useState<'delete' | 'revise' | 'info' | null>(null)
  const [busy, setBusy] = useState(false)
  const swipeStart = useRef<{ x: number; y: number; id: number } | null>(null)

  const navIds = useMemo(() => (ids?.length ? ids : (snap?.entries ?? []).map((x) => x.id)), [ids, snap])
  const navIdx = navIds.indexOf(id)
  const go = useCallback((delta: -1 | 1) => {
    if (navIdx < 0) return
    const nextIdx = navIdx + delta
    if (nextIdx >= 0 && nextIdx < navIds.length) {
      replace({ name: 'entry', id: navIds[nextIdx]!, ids: navIds })
    }
  }, [navIdx, navIds, replace])

  useEffect(() => {
    if (editing || dialog) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, dialog, go])

  const load = useCallback(async () => {
    const e = await db.getEntry(id)
    setEntry(e)
    setVoiceName(await getVoiceName())
  }, [id])
  useEffect(() => { void load() }, [load])

  if (!entry) return <><TopBar title={<span className="visually-hidden">{t('entry.title')}</span>} onBack={back} /><main className="page no-nav" aria-busy="true" /></>
  const states = snap?.states.filter((s) => s.entry_revision_id === entry.id) ?? []
  const audio = snap?.audio.get(entry.id) ?? 'unverified'
  const source = JSON.parse(entry.source_json) as SourceInfo
  const archived = entry.archived_at_utc !== null

  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true)
    try { await fn() } catch (e) { toast(t('common.error', { error: String((e as Error).message ?? e) })) } finally { setBusy(false); setDialog(null) }
  }

  const startEdit = () => setEditing({ simplified: entry.simplified, traditional: entry.traditional ?? '', pinyin: entry.pinyin_canonical, meaning_fr: entry.meaning_fr ?? '', meaning_en: entry.meaning_en ?? '', notes: entry.notes ?? '' })
  const next = editing ? toNewEntry(editing, null) : null
  const substantial = !!next && (toneKey(next.pinyin_canonical) !== toneKey(entry.pinyin_canonical) || (next.meaning_fr ?? '') !== (entry.meaning_fr ?? '') || (next.meaning_en ?? '') !== (entry.meaning_en ?? '') || (next.traditional ?? '') !== (entry.traditional ?? '') || next.simplified !== entry.simplified)
  const dupOfOther = !!next && !!snap?.entries.some((x) => x.id !== entry.id && duplicateKey(x) === duplicateKey(next))

  const saveNotes = run(async () => {
    await db.updateNotes(entry.id, next!.notes); await load(); await reload(); setEditing(null); toast(t('entry.notesSaved'))
  })
  const createRevision = run(async () => {
    const src: SourceInfo = { ...source, confidence: 'user', edited_fields: [...new Set([...source.edited_fields, 'edited_after_creation'])] }
    const rev = await db.reviseEntry(entry.id, { ...next!, source_json: JSON.stringify(src) })
    await reload(); setEditing(null); toast(t('entry.revisionCreated'))
    replace({ name: 'entry', id: rev.id, ids: navIds.map((x) => (x === entry.id ? rev.id : x)) })
  })
  const del = run(async () => {
    const r = await db.deleteEntry(entry.id)
    await reload(); toast(r === 'archived' ? t('entry.archived') : t('entry.deleted')); back()
  })

  if (editing) return (
    <>
      <TopBar title={t('common.edit')} onBack={() => setEditing(null)} backLabel={t('entry.cancelEdit')} />
      <main className="page no-nav screen-enter">
        <EntryFields draft={editing} onChange={setEditing} />
        <div className="stack" style={{ marginTop: 16 }} aria-live="polite">
          {substantial && <p className="note body-m" style={{ margin: 0 }}><Icon name="info" size={20} /><span>{t('entry.substantial1')}<b>{t('entry.newRevision')}</b>{t('entry.substantial2')}</span></p>}
          {dupOfOther && <p className="error-box body-m" style={{ margin: 0 }}>{t('entry.dupOther')}</p>}
        </div>
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={() => setEditing(null)}>{t('common.cancel')}</button>
          <button className="btn filled m" disabled={busy || dupOfOther || !next?.pinyin_canonical} onClick={substantial ? () => setDialog('revise') : saveNotes}>{substantial ? t('entry.createRevision') : t('entry.saveNotes')}</button>
        </div>
      </main>
      <Dialog open={dialog === 'revise'} onClose={() => setDialog(null)} icon="edit" title={t('entry.reviseTitle')}
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>{t('common.cancel')}</button><button className="btn text s" disabled={busy} onClick={createRevision}>{t('entry.create')}</button></>}>
        {t('entry.reviseBody', { word: entry.simplified })}
      </Dialog>
    </>
  )

  const onSwipeStart = (e: PointerEvent<HTMLElement>) => {
    if (dialog || (e.target as Element)?.closest('[data-drawing="true"], button, input, textarea, select')) {
      swipeStart.current = null
      return
    }
    swipeStart.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const onSwipeEnd = (e: PointerEvent<HTMLElement>) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || start.id !== e.pointerId) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      go(dx < 0 ? 1 : -1)
    }
  }

  return (
    <>
      <TopBar
        title={<>
          <span className="visually-hidden">{t('entry.titleOf', { word: entry.simplified })}</span>
          {navIdx >= 0 && navIds.length > 1 && <span className="label-l on-variant tnum">{navIdx + 1} / {navIds.length}</span>}
        </>}
        onBack={back}
        actions={<>
          <button className="icon-btn" aria-label={t('entry.info')} onClick={() => setDialog('info')}><Icon name="info" /></button>
          {!archived && <>
            <button className="icon-btn" aria-label={t('common.edit')} onClick={startEdit}><Icon name="edit" /></button>
            <button className="icon-btn" aria-label={t('common.delete')} onClick={() => setDialog('delete')}><Icon name="delete" /></button>
          </>}
        </>}
      />
      <main
        className="page no-nav screen-enter entry-page"
        onPointerDown={onSwipeStart}
        onPointerUp={onSwipeEnd}
        onPointerCancel={() => { swipeStart.current = null }}
      >
        {archived && <p className="note body-m"><Icon name="info" size={20} />{t('entry.archivedNote')}</p>}
        <section className="word-hero">
          <span className="hz-hero" lang="zh-CN" translate="no" style={{ fontSize: [...entry.simplified].length <= 2 ? 64 : [...entry.simplified].length === 3 ? 52 : 42 }}>{entry.simplified}</span>
          <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
          <span className="body-l meaning">{meaningOf(entry) ?? <i className="on-variant">{t('entry.noMeaning')}</i>}</span>
          {entry.traditional && entry.traditional !== entry.simplified && <span className="body-s on-variant" lang="zh-TW" translate="no">{entry.traditional}</span>}
          {entry.notes && <span className="body-m on-variant">{entry.notes}</span>}
          <div className="audio-row">
            <AudioButton text={entry.simplified} voiceName={voiceName} status={audio} />
            {entry.theme && <span className="chip static">{entry.theme}</span>}
          </div>
        </section>

        <section className="entry-strokes" aria-label={t('entry.strokes')}>
          <div className="card compact-card">
            <StrokeTrainer text={entry.simplified} compact onPracticeComplete={(ch, mistakes) => { if (!archived) void db.recordPractice(entry.id, ch, mistakes) }} />
          </div>
        </section>
      </main>

      <Dialog open={dialog === 'info'} onClose={() => setDialog(null)} icon="info" title={t('entry.reviews')}
        actions={<button className="btn text s" onClick={() => setDialog(null)}>{t('common.close')}</button>}>
        <ul className="list on-container">
          {SKILLS.map((k) => (
            <li key={k.id}><div className="item static two">
              <Icon name={k.icon} className="lead-icon" />
              <span className="grow"><span className="body-l">{t(`skill.${k.id}`)}</span><span className="body-m supporting">{stateLabel(states.find((s) => s.skill === k.id), entry, audio === 'verified')}</span></span>
            </div></li>
          ))}
        </ul>
      </Dialog>

      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} icon="delete" title={t('entry.deleteTitle', { word: entry.simplified })}
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>{t('common.cancel')}</button><button className="btn danger-text s" disabled={busy} onClick={del}>{t('common.delete')}</button></>}>
        {t('entry.deleteBody')}
      </Dialog>
    </>
  )
}
