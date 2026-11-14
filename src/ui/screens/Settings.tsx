import { useEffect, useState } from 'react'
import * as db from '../../adapters/db'
import { DocumentPicker, saveTextAs } from '../../adapters/documents'
import * as reminders from '../../adapters/reminders'
import { engineInfo, isChinese, listVoices, speak, type VoiceInfo } from '../../adapters/tts'
import { DEFAULT_REMINDER, getReminderSetting, getVoiceName, refreshReminder, type ReminderSetting } from '../../app/services'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalContent, validateBackup, type Backup } from '../../domain/backup'
import { useApp } from '../AppContext'

export function SettingsScreen() {
  const { push, reload, toast, snap } = useApp()
  return (
    <section>
      <h2>Paramètres</h2>
      <BackupCard reload={reload} toast={toast} entries={snap?.entries.length ?? 0} />
      <VoiceCard reload={reload} toast={toast} />
      <ReminderCard />
      <div className="card">
        <button onClick={() => push({ name: 'licenses' })}>Sources et licences</button>{' '}
        <button onClick={() => push({ name: 'diagnostic' })}>Diagnostic</button>
      </div>
    </section>
  )
}

type CardProps = { reload: () => Promise<unknown>; toast: (m: string) => void }

async function fingerprint(b: Parameters<typeof canonicalContent>[0]) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalContent(b)))
  return [...new Uint8Array(buf)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** FR-BACKUP-01/02. */
function BackupCard({ reload, toast, entries }: CardProps & { entries: number }) {
  const [last, setLast] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ backup: Backup; name: string | null; blank: boolean } | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => { void db.getSetting<string | null>('last_export_utc', null).then(setLast) }, [])

  const doExport = async () => {
    setBusy(true)
    try {
      const content = await db.dumpAll()
      const now = new Date().toISOString()
      const backup: Backup = { format: BACKUP_FORMAT, format_version: BACKUP_FORMAT_VERSION, exported_at_utc: now, schema_version: await db.schemaVersion(), ...content }
      const res = await saveTextAs(`hanzinote-${now.slice(0, 10)}.json`, 'application/json', JSON.stringify(backup))
      await db.setSetting('last_export_utc', now); setLast(now)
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
      toast(`Restauration annulée, carnet précédent intact : ${String((e as Error).message ?? e)}`); setBusy(false); return
    }
    // La transaction est commitée : on vérifie, et on dit la vérité si l'empreinte diffère.
    const [a, b] = [await fingerprint(preview.backup), await fingerprint(await db.dumpAll())]
    await reload(); void refreshReminder().catch(() => undefined)
    toast(a === b ? `Restauration réussie (empreinte ${a})` : `Restauré, mais le contenu diffère du fichier (${a} ≠ ${b}). Gardez le fichier de sauvegarde.`)
    setPreview(null); setBusy(false)
  }

  return (
    <div className="card">
      <h3>Sauvegarde</h3>
      <p className="warn small">Les données ne sont que sur ce téléphone : désinstaller l’application ou effacer ses données supprime tout le carnet sans sauvegarde externe.</p>
      <p className="muted small">Dernier export : {last ? new Date(last).toLocaleString('fr-FR') : 'jamais'}</p>
      <div className="row"><button className="primary" disabled={busy} onClick={doExport}>Exporter…</button><button disabled={busy} onClick={pick}>Restaurer…</button></div>
      {errors.length > 0 && <div className="error small">Fichier refusé, rien n’a été modifié :<ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
      {preview && (
        <div className="confirm">
          <p><b>{preview.name ?? 'fichier'}</b> — exporté le {new Date(preview.backup.exported_at_utc).toLocaleString('fr-FR')}</p>
          <p className="small">{preview.backup.entry_revisions.filter((r) => !r.archived_at_utc).length} entrées · {preview.backup.review_events.length} révisions · {preview.backup.audio_qualifications.length} qualifications audio</p>
          {!preview.blank && <p className="warn">Le carnet actuel ({entries} entrées) sera <b>entièrement remplacé</b>. En cas d’échec, il reste intact.</p>}
          <button className="danger" disabled={busy} onClick={restore}>{preview.blank ? 'Restaurer' : 'Remplacer le carnet'}</button> <button onClick={() => setPreview(null)}>Annuler</button>
        </div>
      )}
    </div>
  )
}

/** FR-AUDIO-01/02 : voix explicite ; changer de voix rend les vérifications « à revérifier ». */
function VoiceCard({ reload, toast }: CardProps) {
  const [voices, setVoices] = useState<VoiceInfo[] | null>(null)
  const [engine, setEngine] = useState<string>('?')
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
    <div className="card">
      <h3>Voix (synthèse vocale)</h3>
      {err && <p className="error small">{err}</p>}
      <p className="muted small">Moteur : {engine}</p>
      {voices && voices.length === 0 && <p className="warn">Aucune voix chinoise installée : l’écoute reste indisponible.</p>}
      {voices?.map((v) => (
        <label key={v.name} className={`proposal ${current === v.name ? 'on' : ''}`}>
          <input type="radio" name="voice" checked={current === v.name} onChange={() => void choose(v.name)} />
          <span>{v.name} <span className="muted small">· {v.lang} · {v.localService ? 'hors ligne' : 'nécessite le réseau'}</span></span>
        </label>
      ))}
      {current && <button onClick={() => void speak('你好，我是学生。', current)}>Tester</button>}
    </div>
  )
}

/** FR-NOTIF-01..03 : opt-in, permission demandée seulement à l'activation, inexact, 1/jour max. */
function ReminderCard() {
  const [s, setS] = useState<ReminderSetting>(DEFAULT_REMINDER)
  const [perm, setPerm] = useState<string>('?')
  const [info, setInfo] = useState<string>('')
  useEffect(() => {
    void getReminderSetting().then(async (r) => {
      setS(r)
      if (r.enabled) { setPerm(await reminders.permissionState()); const p = await reminders.pending(); setInfo(p ? `prochain : ${p.toLocaleString('fr-FR')}` : 'aucun planifié') }
    })
  }, [])
  const apply = async (next: ReminderSetting) => {
    if (next.enabled && !s.enabled) {
      const p = await reminders.requestPermission()
      setPerm(p)
      if (p !== 'granted') { await db.setSetting('reminder', { ...next, enabled: false }); setS({ ...next, enabled: false }); setInfo('Permission refusée : le rappel reste désactivé. L’application fonctionne normalement.'); return }
    }
    await db.setSetting('reminder', next); setS(next)
    if (!next.enabled) { if (s.enabled) { await reminders.cancelReminder(); setInfo('désactivé') } return }
    const r = await refreshReminder()
    setInfo(r.scheduledAt ? `prochain : ${r.scheduledAt.toLocaleString('fr-FR')} (heure approximative)` : r.reason)
  }
  return (
    <div className="card">
      <h3>Rappel quotidien</h3>
      <label className="switch"><input type="checkbox" checked={s.enabled} onChange={(e) => void apply({ ...s, enabled: e.target.checked })} /> Me rappeler quand des révisions sont dues</label>
      <label>Heure <select value={s.hour} onChange={(e) => void apply({ ...s, hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}</select></label>
      <p className="muted small">Une notification par jour au plus, seulement si des révisions sont dues. Android peut la retarder.{s.enabled ? ` Permission : ${perm}.` : ''}</p>
      {info && <p className="small">{info}</p>}
    </div>
  )
}
