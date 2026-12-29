import { useEffect, useState } from 'react'
import * as db from '../../adapters/db'
import { DocumentPicker, isCancelled, saveTextAs } from '../../adapters/documents'
import * as reminders from '../../adapters/reminders'
import { defaultChineseVoice, isChinese, listVoices, speak, type VoiceInfo } from '../../adapters/tts'
import { DEFAULT_REMINDER, getPace, getReminderSetting, getVoiceName, refreshReminder, type ReminderSetting } from '../../app/services'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalContent, validateBackup, type Backup } from '../../domain/backup'
import { DEFAULT_PACE, type Pace } from '../../domain/fsrs'
import { Dialog, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { applyHanziFont, applyTheme, DEFAULT_HANZI_FONT, DEFAULT_THEME, dynamicColorAvailable, type ColorSource, type HanziFont, type ThemeMode, type ThemeSettings } from '../theme/theme'
import { useApp } from '../AppContext'
import { formatDateTime, setLang, t, type LangPref } from '../../i18n'
import { DEFAULT_LANG } from '../language'

export function SettingsScreen() {
  const { push, reload, toast, snap, back } = useApp()
  return (
    <>
      <TopBar title={t('settings.title')} onBack={back} />
      <main className="page no-nav screen-enter">
        <PaceSection reload={reload} />
        <HanziFontSection />
        <AppearanceSection />
        <LanguageSection />
        <BackupSection reload={reload} toast={toast} entries={snap?.entries.length ?? 0} />
        <VoiceSection reload={reload} toast={toast} />
        <ReminderSection />
        <section className="section" aria-labelledby="about">
          <h2 id="about" className="title-s on-variant">{t('settings.about')}</h2>
          <div className="list">
            <button className="item" onClick={() => push({ name: 'licenses' })}><Icon name="license" className="lead-icon" /><span className="grow body-l">{t('settings.licenses')}</span></button>
          </div>
        </section>
      </main>
    </>
  )
}

type Props = { reload: () => Promise<unknown>; toast: (m: string) => void }

/** FSRS pace; reloading the snapshot recomputes existing due dates. */
function PaceSection({ reload }: { reload: () => Promise<unknown> }) {
  const [pace, setPace] = useState<Pace>(DEFAULT_PACE)
  useEffect(() => { void getPace().then(setPace) }, [])
  const choose = async (p: Pace) => { setPace(p); await db.setSetting('review_pace', p); await reload() }
  return (
    <section className="section" aria-labelledby="pace">
      <h2 id="pace" className="title-s on-variant">{t('pace.title')}</h2>
      <div className="cbg" role="radiogroup" aria-labelledby="pace">
        {(['fast', 'normal'] as const).map((p) => <button key={p} role="radio" aria-checked={pace === p} onClick={() => void choose(p)}>{t(`pace.${p}`)}</button>)}
      </div>
      <p className="body-m on-variant" style={{ margin: '8px 4px 0' }}>{t(`pace.${pace}Sub`)}</p>
    </section>
  )
}

/** Typeface of the characters, with a live sample. */
function HanziFontSection() {
  const [font, setFont] = useState<HanziFont>(DEFAULT_HANZI_FONT)
  useEffect(() => { void db.getSetting<HanziFont>('hanzi_font', DEFAULT_HANZI_FONT).then(setFont) }, [])
  const choose = (f: HanziFont) => { setFont(f); applyHanziFont(f); void db.setSetting('hanzi_font', f) }
  return (
    <section className="section" aria-labelledby="hanzi-font">
      <h2 id="hanzi-font" className="title-s on-variant">{t('hanziFont.title')}</h2>
      <div className="cbg" role="radiogroup" aria-labelledby="hanzi-font">
        {(['kai', 'song'] as const).map((f) => <button key={f} role="radio" aria-checked={font === f} onClick={() => choose(f)}>{t(`hanziFont.${f}`)}</button>)}
      </div>
      <p className="hz-l" lang="zh-CN" translate="no" style={{ margin: '12px 4px 0' }}>我很喜欢这本书</p>
    </section>
  )
}

/** Theme: mode via connected button group (exclusive), color via radio list. */
function AppearanceSection() {
  const [theme, setTheme] = useState<ThemeSettings>(DEFAULT_THEME)
  useEffect(() => { void db.getSetting<ThemeSettings>('theme', DEFAULT_THEME).then(setTheme) }, [])
  const save = (next: ThemeSettings) => { setTheme(next); applyTheme(next); void db.setSetting('theme', next) }
  const modes: Array<{ id: ThemeMode; label: string; icon: 'palette' | 'light_mode' | 'dark_mode' }> = [
    { id: 'system', label: t('theme.system'), icon: 'palette' }, { id: 'light', label: t('theme.light'), icon: 'light_mode' }, { id: 'dark', label: t('theme.dark'), icon: 'dark_mode' },
  ]
  const dyn = dynamicColorAvailable()
  const colors: Array<{ id: ColorSource; label: string; sub: string; disabled?: boolean }> = [
    { id: 'wallpaper', label: t('color.wallpaper'), sub: dyn ? t('color.wallpaperSub') : t('color.unavailable'), disabled: !dyn },
    { id: 'cinnabar', label: t('color.cinnabar'), sub: t('color.cinnabarSub') },
  ]
  return (
    <section className="section" aria-labelledby="appearance">
      <h2 id="appearance" className="title-s on-variant">{t('settings.appearance')}</h2>
      <div className="cbg" role="radiogroup" aria-label={t('theme.label')}>
        {modes.map((m) => <button key={m.id} role="radio" aria-checked={theme.mode === m.id} onClick={() => save({ ...theme, mode: m.id })}><Icon name={m.icon} size={18} />{m.label}</button>)}
      </div>
      <div className="list" role="radiogroup" aria-label={t('color.label')} style={{ marginTop: 8 }}>
        {colors.map((c) => (
          <label key={c.id} className="item check-row two" style={{ opacity: c.disabled ? 0.38 : 1 }}>
            <input type="radio" name="color" disabled={c.disabled} checked={theme.color === c.id && !c.disabled} onChange={() => save({ ...theme, color: c.id })} />
            <span className="grow"><span className="body-l">{c.label}</span><span className="body-m supporting">{c.sub}</span></span>
          </label>
        ))}
      </div>
    </section>
  )
}

/** Interface language: follows the system unless forced. */
function LanguageSection() {
  const [pref, setPref] = useState<LangPref>(DEFAULT_LANG)
  useEffect(() => { void db.getSetting<LangPref>('language', DEFAULT_LANG).then(setPref) }, [])
  const choose = (p: LangPref) => { setPref(p); setLang(p); void db.setSetting('language', p) }
  const options: Array<{ id: LangPref; label: string }> = [
    { id: 'system', label: t('language.system') }, { id: 'en', label: t('language.en') }, { id: 'fr', label: t('language.fr') },
  ]
  return (
    <section className="section" aria-labelledby="language">
      <h2 id="language" className="title-s on-variant">{t('language.title')}</h2>
      <div className="list" role="radiogroup" aria-labelledby="language">
        {options.map((o) => (
          <label key={o.id} className="item check-row">
            <input type="radio" name="language" checked={pref === o.id} onChange={() => choose(o.id)} />
            <span className="grow body-l" lang={o.id === 'system' ? undefined : o.id}>{o.label}</span>
          </label>
        ))}
      </div>
    </section>
  )
}

async function fingerprint(b: Parameters<typeof canonicalContent>[0]) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalContent(b)))
  return [...new Uint8Array(buf)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** FR-BACKUP-01/02. */
function BackupSection({ reload, toast, entries }: Props & { entries: number }) {
  const [last, setLast] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ backup: Backup; name: string | null; blank: boolean } | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => { void db.getSetting<string | null>('last_export_utc', null).then(setLast) }, [])

  const doExport = async () => {
    setBusy(true)
    try {
      const content = await db.dumpAll()
      const at = new Date().toISOString()
      const backup: Backup = { format: BACKUP_FORMAT, format_version: BACKUP_FORMAT_VERSION, exported_at_utc: at, schema_version: await db.schemaVersion(), ...content }
      const res = await saveTextAs(`hanzinote-${at.slice(0, 10)}.json`, 'application/json', JSON.stringify(backup))
      await db.setSetting('last_export_utc', at); setLast(at)
      toast(t('backup.written', { kb: Math.round(res.bytes / 1024), fp: await fingerprint(content) }))
    } catch (e) { if (!isCancelled(e)) toast(t('backup.exportFailed', { error: String((e as Error).message ?? e) })) } finally { setBusy(false) }
  }

  const pick = async () => {
    setErrors([]); setPreview(null)
    try {
      const f = await DocumentPicker.openDocument({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] })
      const v = validateBackup(f.content, db.SCHEMA_VERSION)
      if (!v.ok) { setErrors(v.errors.slice(0, 8)); return }
      setPreview({ backup: v.backup, name: f.name, blank: await db.isBlank() })
    } catch (e) { if (!isCancelled(e)) toast(t('backup.readFailed', { error: String((e as Error).message ?? e) })) }
  }

  const restore = async () => {
    if (!preview) return
    setBusy(true)
    try {
      await db.replaceAllWith(preview.backup)
    } catch (e) {
      toast(t('backup.restoreFailed', { error: String((e as Error).message ?? e) })); setBusy(false); setPreview(null); return
    }
    // Transaction committed: verify, and report truthfully if the fingerprint differs.
    const [a, b] = [await fingerprint(preview.backup), await fingerprint(await db.dumpAll())]
    await reload(); void refreshReminder().catch(() => undefined)
    toast(a === b ? t('backup.restored', { fp: a }) : t('backup.restoredMismatch', { a, b }))
    setPreview(null); setBusy(false)
  }

  const merge = async () => {
    if (!preview) return
    setBusy(true)
    try {
      const n = await db.mergeWith(preview.backup)
      await reload(); void refreshReminder().catch(() => undefined)
      toast(t('import.saved', { n }))
    } catch (e) { toast(t('backup.restoreFailed', { error: String((e as Error).message ?? e) })) } finally { setPreview(null); setBusy(false) }
  }

  return (
    <section className="section" aria-labelledby="backup">
      <h2 id="backup" className="title-s on-variant">{t('backup.title')}</h2>
      <div className="list">
        <button className="item two" disabled={busy} onClick={doExport}><Icon name="upload" className="lead-icon" />
          <span className="grow"><span className="body-l">{t('backup.export')}</span><span className="body-m supporting">{last ? t('backup.lastExport', { date: formatDateTime(new Date(last)) }) : t('backup.never')}</span></span></button>
        <button className="item two" disabled={busy} onClick={pick}><Icon name="download" className="lead-icon" />
          <span className="grow"><span className="body-l">{t('backup.restore')}</span><span className="body-m supporting">{t('backup.restoreSub')}</span></span></button>
      </div>
      {errors.length > 0 && <div className="error-box body-m" role="alert">{t('backup.rejected')}<ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      <Dialog open={!!preview} onClose={() => setPreview(null)} icon="download" title={preview?.blank ? t('backup.restoreTitle') : t('backup.replaceTitle')}
        actions={<><button className="btn text s" onClick={() => setPreview(null)}>{t('common.cancel')}</button><button className={preview?.blank ? 'btn text s' : 'btn danger-text s'} disabled={busy} onClick={restore}>{preview?.blank ? t('backup.restoreAction') : t('backup.replaceAction')}</button>{!preview?.blank && <button className="btn text s" disabled={busy} onClick={merge}>{t('backup.mergeAction')}</button>}</>}>
        {preview && <>
          <p style={{ margin: '0 0 8px' }}><b>{preview.name ?? t('backup.file')}</b>{t('backup.exportedOn', { date: formatDateTime(new Date(preview.backup.exported_at_utc)) })}</p>
          <p style={{ margin: '0 0 8px' }}>{t('backup.counts', { words: preview.backup.entry_revisions.filter((r) => !r.archived_at_utc).length, reviews: preview.backup.review_events.length })}</p>
          {!preview.blank && <p style={{ margin: 0 }}>{t('backup.mergeBody')}{t('backup.replace1', { n: entries })}<b>{t('backup.replaceBold')}</b>{t('backup.replace2')}</p>}
        </>}
      </Dialog>
    </section>
  )
}

/** FR-AUDIO-01/02: explicit voice selection. */
function VoiceSection({ reload, toast }: Props) {
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null)
  const [current, setCurrent] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    void (async () => {
      try {
        const [all, cur] = await Promise.all([listVoices(), getVoiceName()])
        const zh = all.filter((v) => isChinese(v.lang))
        setVoices(zh); setCurrent(cur)
        if (!cur && zh.length) {
          const pickDefault = defaultChineseVoice(zh)!
          await db.setSetting('tts_voice', pickDefault.name); setCurrent(pickDefault.name); await reload()
        }
      } catch (e) { setErr(String((e as Error).message ?? e)) }
    })()
  }, [reload])
  const choose = async (name: string) => { await db.setSetting('tts_voice', name); setCurrent(name); await reload(); toast(t('voice.changed')) }
  return (
    <section className="section" aria-labelledby="voice">
      <h2 id="voice" className="title-s on-variant">{t('voice.title')}</h2>
      {err && <p className="error-box body-m" role="alert">{err}</p>}
      {voices && voices.length === 0 && <p className="note body-m"><Icon name="hearing" size={20} />{t('voice.none')}</p>}
      <div className="list" role="radiogroup" aria-label={t('voice.group')}>
        {voices?.map((v) => (
          <label key={v.name} className="item check-row two">
            <input type="radio" name="voice" checked={current === v.name} onChange={() => void choose(v.name)} />
            <span className="grow"><span className="body-l ellipsis">{t('voice.item', { n: voices.indexOf(v) + 1 })}{v.localService ? '' : t('voice.online')}</span><span className="body-m supporting">{v.name}</span></span>
          </label>
        ))}
      </div>
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <span />
        {current && <button className="btn tonal s" onClick={() => void speak('你好，我是学生。', current)}><Icon name="volume_up" />{t('voice.test')}</button>}
      </div>
    </section>
  )
}

/** FR-NOTIF-01..03: opt-in, permission requested only when enabled, inexact, 1/day max. */
function ReminderSection() {
  const [s, setS] = useState<ReminderSetting>(DEFAULT_REMINDER)
  const [perm, setPerm] = useState<string>('?')
  const [info, setInfo] = useState<string>('')
  useEffect(() => {
    void getReminderSetting().then(async (r) => {
      setS(r)
      if (r.enabled) { setPerm(await reminders.permissionState()); const p = await reminders.pending(); setInfo(p ? t('reminder.next', { date: formatDateTime(p) }) : t('reminder.none')) }
    })
  }, [])
  const apply = async (next: ReminderSetting) => {
    if (next.enabled && !s.enabled) {
      const p = await reminders.requestPermission()
      setPerm(p)
      if (p !== 'granted') { await db.setSetting('reminder', { ...next, enabled: false }); setS({ ...next, enabled: false }); setInfo(t('reminder.denied')); return }
    }
    await db.setSetting('reminder', next); setS(next)
    if (!next.enabled) { if (s.enabled) { await reminders.cancelReminder(); setInfo(t('reminder.off')) } return }
    const r = await refreshReminder()
    setInfo(r.scheduledAt ? t('reminder.nextApprox', { date: formatDateTime(r.scheduledAt) }) : r.reason)
  }
  return (
    <section className="section" aria-labelledby="reminder">
      <h2 id="reminder" className="title-s on-variant">{t('reminder.title')}</h2>
      <div className="list">
        <label className="item two">
          <Icon name="notifications" className="lead-icon" />
          <span className="grow"><span className="body-l">{t('reminder.toggle')}</span><span className="body-m supporting">{t('reminder.sub')}{s.enabled && perm !== 'granted' ? t('reminder.blocked') : ''}</span></span>
          <input type="checkbox" role="switch" name="reminder" className="switch" aria-label={t('reminder.aria')} checked={s.enabled} onChange={(e) => void apply({ ...s, enabled: e.target.checked })} />
        </label>
        <label className="item static two">
          <Icon name="schedule" className="lead-icon" />
          <span className="grow body-l">{t('reminder.hour')}</span>
          <select className="body-l" name="reminder-hour" aria-label={t('reminder.hourAria')} value={s.hour} onChange={(e) => void apply({ ...s, hour: Number(e.target.value) })}
            style={{ border: 'none', background: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-on-surface)', borderRadius: 8, padding: '8px 12px', minHeight: 40 }}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{t('reminder.hourOption', { h })}</option>)}
          </select>
        </label>
      </div>
      {info && <p className="body-m on-variant" role="status" style={{ margin: '0 4px' }}>{info}</p>}
    </section>
  )
}
