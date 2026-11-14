import { useEffect, useState } from 'react'
import * as db from '../../adapters/db'
import { DocumentPicker, saveTextAs } from '../../adapters/documents'
import * as reminders from '../../adapters/reminders'
import { engineInfo, isChinese, listVoices, speak, type VoiceInfo } from '../../adapters/tts'
import { DEFAULT_REMINDER, getReminderSetting, getVoiceName, refreshReminder, type ReminderSetting } from '../../app/services'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalContent, validateBackup, type Backup } from '../../domain/backup'
import { Dialog, TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { applyTheme, DEFAULT_THEME, dynamicColorAvailable, type ColorSource, type ThemeMode, type ThemeSettings } from '../theme/theme'
import { useApp } from '../AppContext'

export function SettingsScreen() {
  const { push, reload, toast, snap, back } = useApp()
  return (
    <>
      <TopBar title="Paramètres" onBack={back} />
      <main className="page no-nav screen-enter">
        <AppearanceSection />
        <BackupSection reload={reload} toast={toast} entries={snap?.entries.length ?? 0} />
        <VoiceSection reload={reload} toast={toast} />
        <ReminderSection />
        <section className="section" aria-labelledby="about">
          <h2 id="about" className="title-s on-variant">À propos</h2>
          <div className="list">
            <button className="item" onClick={() => push({ name: 'licenses' })}><Icon name="license" className="lead-icon" /><span className="grow body-l">Sources et licences</span></button>
            <button className="item" onClick={() => push({ name: 'diagnostic' })}><Icon name="bug_report" className="lead-icon" /><span className="grow body-l">Diagnostic</span></button>
          </div>
        </section>
      </main>
    </>
  )
}

type Props = { reload: () => Promise<unknown>; toast: (m: string) => void }

/** Thème : mode via groupe connecté (choix exclusif), couleur via liste radio. */
function AppearanceSection() {
  const [t, setT] = useState<ThemeSettings>(DEFAULT_THEME)
  useEffect(() => { void db.getSetting<ThemeSettings>('theme', DEFAULT_THEME).then(setT) }, [])
  const save = (next: ThemeSettings) => { setT(next); applyTheme(next); void db.setSetting('theme', next) }
  const modes: Array<{ id: ThemeMode; label: string; icon: 'palette' | 'light_mode' | 'dark_mode' }> = [
    { id: 'system', label: 'Système', icon: 'palette' }, { id: 'light', label: 'Clair', icon: 'light_mode' }, { id: 'dark', label: 'Sombre', icon: 'dark_mode' },
  ]
  const dyn = dynamicColorAvailable()
  const colors: Array<{ id: ColorSource; label: string; sub: string; disabled?: boolean }> = [
    { id: 'wallpaper', label: 'Couleurs du fond d’écran', sub: dyn ? 'Material You' : 'Indisponible : Android 12 ou plus requis', disabled: !dyn },
    { id: 'cinnabar', label: 'Cinabre', sub: 'Couleur propre à HanziNote' },
  ]
  return (
    <section className="section" aria-labelledby="appearance">
      <h2 id="appearance" className="title-s on-variant">Apparence</h2>
      <div className="cbg" role="radiogroup" aria-label="Thème">
        {modes.map((m) => <button key={m.id} role="radio" aria-checked={t.mode === m.id} onClick={() => save({ ...t, mode: m.id })}><Icon name={m.icon} size={18} />{m.label}</button>)}
      </div>
      <div className="list" role="radiogroup" aria-label="Couleurs" style={{ marginTop: 8 }}>
        {colors.map((c) => (
          <label key={c.id} className="item check-row two" style={{ opacity: c.disabled ? 0.38 : 1 }}>
            <input type="radio" name="color" disabled={c.disabled} checked={t.color === c.id && !c.disabled} onChange={() => save({ ...t, color: c.id })} />
            <span className="grow"><span className="body-l">{c.label}</span><span className="body-m supporting">{c.sub}</span></span>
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
      toast(`Sauvegarde écrite (${Math.round(res.bytes / 1024)} Ko, empreinte ${await fingerprint(content)})`)
    } catch (e) { if (!String(e).includes('Annulé')) toast(`Export impossible : ${String((e as Error).message ?? e)}`) } finally { setBusy(false) }
  }

  const pick = async () => {
    setErrors([]); setPreview(null)
    try {
      const f = await DocumentPicker.openDocument({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] })
      const v = validateBackup(f.content, db.SCHEMA_VERSION)
      if (!v.ok) { setErrors(v.errors.slice(0, 8)); return }
      setPreview({ backup: v.backup, name: f.name, blank: await db.isBlank() })
    } catch (e) { if (!String(e).includes('Annulé')) toast(`Lecture impossible : ${String((e as Error).message ?? e)}`) }
  }

  const restore = async () => {
    if (!preview) return
    setBusy(true)
    try {
      await db.replaceAllWith(preview.backup)
    } catch (e) {
      toast(`Restauration annulée, carnet précédent intact : ${String((e as Error).message ?? e)}`); setBusy(false); setPreview(null); return
    }
    // La transaction est commitée : on vérifie, et on dit la vérité si l'empreinte diffère.
    const [a, b] = [await fingerprint(preview.backup), await fingerprint(await db.dumpAll())]
    await reload(); void refreshReminder().catch(() => undefined)
    toast(a === b ? `Restauration réussie (empreinte ${a})` : `Restauré, mais le contenu diffère du fichier (${a} ≠ ${b}). Gardez le fichier de sauvegarde.`)
    setPreview(null); setBusy(false)
  }

  return (
    <section className="section" aria-labelledby="backup">
      <h2 id="backup" className="title-s on-variant">Sauvegarde</h2>
      <p className="note body-m" style={{ margin: 0 }}><Icon name="info" size={20} />Le carnet n’existe que sur ce téléphone : désinstaller l’application ou effacer ses données le supprime sans sauvegarde externe.</p>
      <div className="list">
        <button className="item two" disabled={busy} onClick={doExport}><Icon name="upload" className="lead-icon" />
          <span className="grow"><span className="body-l">Exporter le carnet…</span><span className="body-m supporting">Dernier export : {last ? new Date(last).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'jamais'}</span></span></button>
        <button className="item two" disabled={busy} onClick={pick}><Icon name="download" className="lead-icon" />
          <span className="grow"><span className="body-l">Restaurer…</span><span className="body-m supporting">Depuis un fichier .json exporté</span></span></button>
      </div>
      {errors.length > 0 && <div className="error-box body-m" role="alert">Fichier refusé, rien n’a été modifié :<ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      <Dialog open={!!preview} onClose={() => setPreview(null)} icon="download" title={preview?.blank ? 'Restaurer ce carnet ?' : 'Remplacer le carnet ?'}
        actions={<><button className="btn text s" onClick={() => setPreview(null)}>Annuler</button><button className={preview?.blank ? 'btn text s' : 'btn danger-text s'} disabled={busy} onClick={restore}>{preview?.blank ? 'Restaurer' : 'Remplacer'}</button></>}>
        {preview && <>
          <p style={{ margin: '0 0 8px' }}><b>{preview.name ?? 'fichier'}</b>, exporté le {new Date(preview.backup.exported_at_utc).toLocaleString('fr-FR')}.</p>
          <p style={{ margin: '0 0 8px' }}>{preview.backup.entry_revisions.filter((r) => !r.archived_at_utc).length} entrées · {preview.backup.review_events.length} révisions · {preview.backup.audio_qualifications.length} prononciations vérifiées.</p>
          {!preview.blank && <p style={{ margin: 0 }}>Le carnet actuel ({entries} entrées) sera <b>entièrement remplacé</b>. En cas d’échec, il reste intact.</p>}
        </>}
      </Dialog>
    </section>
  )
}

/** FR-AUDIO-01/02 : voix explicite ; changer de voix rend les vérifications « à revérifier ». */
function VoiceSection({ reload, toast }: Props) {
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null)
  const [engine, setEngine] = useState<string>('…')
  const [current, setCurrent] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    void (async () => {
      try {
        const [all, info, cur] = await Promise.all([listVoices(), engineInfo(), getVoiceName()])
        const zh = all.filter((v) => isChinese(v.lang))
        setVoices(zh); setEngine(info.defaultEngine); setCurrent(cur)
        if (!cur && zh.length) {
          const pickDefault = zh.find((v) => v.localService) ?? zh[0]!
          await db.setSetting('tts_voice', pickDefault.name); setCurrent(pickDefault.name); await reload()
        }
      } catch (e) { setErr(String((e as Error).message ?? e)) }
    })()
  }, [reload])
  const choose = async (name: string) => { await db.setSetting('tts_voice', name); setCurrent(name); await reload(); toast('Voix changée : les prononciations vérifiées avec une autre voix sont à revérifier') }
  return (
    <section className="section" aria-labelledby="voice">
      <h2 id="voice" className="title-s on-variant">Voix (synthèse vocale)</h2>
      {err && <p className="error-box body-m" role="alert">{err}</p>}
      {voices && voices.length === 0 && <p className="note body-m"><Icon name="hearing" size={20} />Aucune voix chinoise installée : l’écoute reste indisponible.</p>}
      <div className="list" role="radiogroup" aria-label="Voix chinoise">
        {voices?.map((v) => (
          <label key={v.name} className="item check-row two">
            <input type="radio" name="voice" checked={current === v.name} onChange={() => void choose(v.name)} />
            <span className="grow"><span className="body-l ellipsis">{v.name}</span><span className="body-m supporting">{v.lang} · {v.localService ? 'hors ligne' : 'nécessite le réseau'}</span></span>
          </label>
        ))}
      </div>
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <span className="body-s on-variant">Moteur : {engine}</span>
        {current && <button className="btn tonal s" onClick={() => void speak('你好，我是学生。', current)}><Icon name="volume_up" />Tester</button>}
      </div>
    </section>
  )
}

/** FR-NOTIF-01..03 : opt-in, permission demandée seulement à l'activation, inexact, 1/jour max. */
function ReminderSection() {
  const [s, setS] = useState<ReminderSetting>(DEFAULT_REMINDER)
  const [perm, setPerm] = useState<string>('?')
  const [info, setInfo] = useState<string>('')
  useEffect(() => {
    void getReminderSetting().then(async (r) => {
      setS(r)
      if (r.enabled) { setPerm(await reminders.permissionState()); const p = await reminders.pending(); setInfo(p ? `Prochain rappel : ${p.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Aucun rappel planifié') }
    })
  }, [])
  const apply = async (next: ReminderSetting) => {
    if (next.enabled && !s.enabled) {
      const p = await reminders.requestPermission()
      setPerm(p)
      if (p !== 'granted') { await db.setSetting('reminder', { ...next, enabled: false }); setS({ ...next, enabled: false }); setInfo('Permission refusée : le rappel reste désactivé. L’application fonctionne normalement.'); return }
    }
    await db.setSetting('reminder', next); setS(next)
    if (!next.enabled) { if (s.enabled) { await reminders.cancelReminder(); setInfo('Rappel désactivé') } return }
    const r = await refreshReminder()
    setInfo(r.scheduledAt ? `Prochain rappel : ${r.scheduledAt.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} (heure approximative)` : r.reason)
  }
  return (
    <section className="section" aria-labelledby="reminder">
      <h2 id="reminder" className="title-s on-variant">Rappel quotidien</h2>
      <div className="list">
        <label className="item two">
          <Icon name="notifications" className="lead-icon" />
          <span className="grow"><span className="body-l">Me rappeler quand des révisions sont dues</span><span className="body-m supporting">Une notification par jour au plus{s.enabled ? ` · permission : ${perm}` : ''}</span></span>
          <input type="checkbox" role="switch" name="reminder" className="switch" aria-label="Me rappeler" checked={s.enabled} onChange={(e) => void apply({ ...s, enabled: e.target.checked })} />
        </label>
        <label className="item static two">
          <Icon name="schedule" className="lead-icon" />
          <span className="grow body-l">Heure</span>
          <select className="body-l" name="reminder-hour" aria-label="Heure du rappel" value={s.hour} onChange={(e) => void apply({ ...s, hour: Number(e.target.value) })}
            style={{ border: 'none', background: 'var(--md-sys-color-surface-container-highest)', color: 'var(--md-sys-color-on-surface)', borderRadius: 8, padding: '8px 12px', minHeight: 40 }}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}
          </select>
        </label>
      </div>
      {info && <p className="body-m on-variant" role="status" style={{ margin: '0 4px' }}>{info}</p>}
      <p className="body-s on-variant" style={{ margin: '0 4px' }}>Android peut retarder la notification ; elle n’est envoyée que si des révisions sont dues.</p>
    </section>
  )
}
