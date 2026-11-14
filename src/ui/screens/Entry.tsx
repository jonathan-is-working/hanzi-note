import { useCallback, useEffect, useState } from 'react'
import * as db from '../../adapters/db'
import { now } from '../../app/clock'
import { getVoiceName } from '../../app/services'
import type { EntryRevisionRow, SkillStateRow } from '../../domain/backup'
import { AUDIO_LABELS } from '../../domain/audio'
import * as F from '../../domain/fsrs'
import { duplicateKey, hasMeaning, type SourceInfo } from '../../domain/lexicon'
import { toMarked, toneKey } from '../../domain/pinyin'
import { AudioButton } from '../components/AudioButton'
import { EntryFields, type EntryDraft } from '../components/EntryFields'
import { StrokeTrainer } from '../components/StrokeTrainer'
import { toNewEntry } from '../draft'
import { useApp } from '../AppContext'

const SKILL_FR = { reading: 'Lecture', writing: 'Écriture', listening: 'Écoute' } as const
const STATUS_FR: Record<string, string> = { new: 'nouveau', learning: 'apprentissage', review: 'révision', relearning: 'réapprentissage' }

function stateLabel(s: SkillStateRow | undefined, e: EntryRevisionRow, audioOk: boolean) {
  if (!hasMeaning(e)) return 'bloqué : sens non défini'
  if (s?.skill === 'listening' && !audioOk) return 'bloqué : audio à vérifier'
  if (!s?.scheduler_card_json) return 'pas encore introduit'
  const c = F.deserializeCard(s.scheduler_card_json)
  const due = new Date(s.due_at_utc!)
  return `${STATUS_FR[c.scheduleStatus] ?? c.scheduleStatus} · ${c.reps} révision(s), ${c.lapses} oubli(s) · prochaine ${due <= now() ? 'maintenant' : due.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`
}

export function EntryScreen({ id }: { id: string }) {
  const { snap, reload, back, toast, replace } = useApp()
  const [entry, setEntry] = useState<EntryRevisionRow | null>(null)
  const [history, setHistory] = useState<Array<EntryRevisionRow & { events: number }>>([])
  const [practice, setPractice] = useState(0)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const [editing, setEditing] = useState<EntryDraft | null>(null)
  const [confirm, setConfirm] = useState<'revise' | 'delete' | 'verify' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const e = await db.getEntry(id)
    setEntry(e)
    if (e) { setHistory(await db.entryHistory(e.entry_id)); setPractice(await db.practiceCount(e.id)) }
    setVoiceName(await getVoiceName())
  }, [id])
  useEffect(() => { void load() }, [load])

  if (!entry) return <p className="muted">Chargement…</p>
  const states = snap?.states.filter((s) => s.entry_revision_id === entry.id) ?? []
  const audio = snap?.audio.get(entry.id) ?? 'unverified'
  const source = JSON.parse(entry.source_json) as SourceInfo
  const homos = (snap?.entries ?? []).filter((x) => x.entry_id !== entry.entry_id && toneKey(x.pinyin_canonical) === toneKey(entry.pinyin_canonical))
  const archived = entry.archived_at_utc !== null

  const run = (fn: () => Promise<void>) => async () => { setBusy(true); try { await fn() } catch (e) { toast(`Erreur : ${String((e as Error).message ?? e)}`) } finally { setBusy(false); setConfirm(null) } }

  const qualify = (status: 'verified' | 'unavailable' | null) => run(async () => {
    const v = snap?.voice
    if (!v) { toast('Choisissez d’abord une voix chinoise dans Paramètres → Voix.'); return }
    if (status === null) await db.clearAudioQualification(entry.id, v)
    else await db.setAudioQualification({ ...v, entry_revision_id: entry.id, status, audio_source: 'tts', verified_at_utc: now().toISOString() })
    await reload(); toast(status === 'verified' ? 'Prononciation marquée vérifiée pour cette voix' : status === 'unavailable' ? 'Prononciation marquée incorrecte' : 'Qualification retirée')
  })

  const startEdit = () => setEditing({ simplified: entry.simplified, traditional: entry.traditional ?? '', pinyin: entry.pinyin_canonical, meaning_fr: entry.meaning_fr ?? '', meaning_en: entry.meaning_en ?? '', notes: entry.notes ?? '' })
  const next = editing ? toNewEntry(editing, null) : null
  const substantial = next && (toneKey(next.pinyin_canonical) !== toneKey(entry.pinyin_canonical) || (next.meaning_fr ?? '') !== (entry.meaning_fr ?? '') || (next.meaning_en ?? '') !== (entry.meaning_en ?? '') || (next.traditional ?? '') !== (entry.traditional ?? '') || next.simplified !== entry.simplified)
  const dupOfOther = next && snap?.entries.some((x) => x.id !== entry.id && duplicateKey(x) === duplicateKey(next))

  const saveEdit = run(async () => {
    if (!next || !editing) return
    if (!substantial) { await db.updateNotes(entry.id, next.notes); await load(); await reload(); setEditing(null); toast('Notes enregistrées (révisions conservées)'); return }
    // Provenance : on garde la proposition d'origine et on marque les champs modifiés.
    const src: SourceInfo = { ...source, confidence: 'user', edited_fields: [...new Set([...source.edited_fields, 'edited_after_creation'])] }
    const rev = await db.reviseEntry(entry.id, { ...next, source_json: JSON.stringify(src) })
    await reload(); setEditing(null); toast('Nouvelle révision créée ; ancien historique conservé'); replace({ name: 'entry', id: rev.id })
  })

  const del = run(async () => {
    const r = await db.deleteEntry(entry.id)
    await reload(); toast(r === 'archived' ? 'Entrée archivée (historique conservé)' : 'Entrée supprimée'); back()
  })

  return (
    <section className="entry">
      {archived && <p className="note">Révision archivée — consultation seule.</p>}
      <div className="hero">
        <span className="hz-xl" lang="zh-CN">{entry.simplified}</span>
        <div>
          <div className="py-l">{toMarked(entry.pinyin_canonical, ' ')}</div>
          {entry.traditional && <div className="muted">trad. {entry.traditional}</div>}
        </div>
      </div>
      <p className="meaning">{entry.meaning_fr ?? <i>sens français non défini</i>}</p>
      {entry.meaning_en && <p className="muted small">EN : {entry.meaning_en}</p>}
      {entry.notes && <p className="small">📝 {entry.notes}</p>}

      <div className="card">
        <h3>Prononciation</h3>
        <AudioButton text={entry.simplified} voiceName={voiceName} status={audio} />
        <p className="muted small">La synthèse vocale peut se tromper de lecture ou de ton (polyphones, ton neutre, sandhi). Seule une prononciation <b>vérifiée pour la voix actuelle</b> active l’épreuve d’écoute.</p>
        {homos.length > 0 && <p className="note small">Homophones dans le carnet : {homos.map((h) => h.simplified).join('、')} — l’épreuve d’écoute acceptera ces réponses.</p>}
        {!archived && (confirm === 'verify' ? (
          <div className="confirm">
            <p>Confirmez-vous avoir comparé cette lecture ({toMarked(entry.pinyin_canonical, ' ')}) à votre cours, votre enseignant ou une source fiable, et qu’elle est correcte <b>pour cette voix</b> ?</p>
            <button className="primary" disabled={busy} onClick={qualify('verified')}>Oui, vérifiée</button> <button onClick={() => setConfirm(null)}>Annuler</button>
          </div>
        ) : (
          <div className="row">
            <button disabled={busy || !snap?.voice || audio === 'verified'} onClick={() => setConfirm('verify')}>Marquer vérifiée…</button>
            <button disabled={busy || !snap?.voice || audio === 'unavailable'} onClick={qualify('unavailable')}>Incorrecte</button>
            {(audio === 'verified' || audio === 'unavailable') && <button disabled={busy} onClick={qualify(null)}>Retirer</button>}
          </div>
        ))}
        {!snap?.voice && <p className="warn small">Aucune voix chinoise choisie (Paramètres → Voix).</p>}
        <p className="muted small">État : {AUDIO_LABELS[audio]}</p>
      </div>

      <div className="card">
        <h3>Révisions</h3>
        <ul className="skills">
          {(['reading', 'writing', 'listening'] as const).map((k) => <li key={k}><b>{SKILL_FR[k]}</b> — {stateLabel(states.find((s) => s.skill === k), entry, audio === 'verified')}</li>)}
        </ul>
        <p className="muted small">Écriture : rappel manuscrit autoévalué ; ordre des traits non vérifié.</p>
      </div>

      <div className="card">
        <h3>Tracé</h3>
        <StrokeTrainer text={entry.simplified} onPracticeComplete={(ch, mistakes) => { if (!archived) void db.recordPractice(entry.id, ch, mistakes).then(() => setPractice((n) => n + 1)) }} />
        <p className="muted small">Entraînements guidés terminés : {practice} (diagnostic seulement, aucun effet sur les révisions).</p>
      </div>

      {!archived && (editing ? (
        <div className="card">
          <h3>Modifier</h3>
          <EntryFields draft={editing} onChange={setEditing} />
          {substantial && <p className="warn">Modification substantielle (lecture, sens ou forme) : les révisions passées ne concernent plus exactement cette carte. Une <b>nouvelle révision</b> sera créée avec des états de révision réinitialisés ; l’historique de l’ancienne est conservé.</p>}
          {dupOfOther && <p className="warn">Doublon d’une autre entrée.</p>}
          <div className="row"><button className="primary" disabled={busy || !!dupOfOther || !next?.pinyin_canonical} onClick={saveEdit}>{substantial ? 'Créer la nouvelle révision' : 'Enregistrer les notes'}</button><button onClick={() => setEditing(null)}>Annuler</button></div>
        </div>
      ) : (
        <div className="row">
          <button onClick={startEdit}>Modifier</button>
          {confirm === 'delete'
            ? <><button className="danger" disabled={busy} onClick={del}>Confirmer la suppression</button><button onClick={() => setConfirm(null)}>Annuler</button></>
            : <button className="danger" onClick={() => setConfirm('delete')}>Supprimer…</button>}
        </div>
      ))}
      {confirm === 'delete' && <p className="muted small">Si l’entrée a un historique, elle sera archivée (non effacée) pour préserver les preuves.</p>}

      <details className="card">
        <summary>Provenance et historique</summary>
        <p className="small">Confiance : <b>{source.confidence}</b>{source.edited_fields.length ? ` · champs modifiés : ${source.edited_fields.join(', ')}` : ''}</p>
        {source.proposal?.sources.map((s, i) => <p key={i} className="small muted">{s.source_id} {s.source_release} · {s.source_entry_id}</p>)}
        <ul className="small">
          {history.map((h) => <li key={h.id}>{new Date(h.created_at_utc).toLocaleDateString('fr-FR')} — {toMarked(h.pinyin_canonical, ' ')} · {h.meaning_fr ?? h.meaning_en ?? '—'} · {h.events} événement(s){h.archived_at_utc ? ' · archivée' : ' · actuelle'}</li>)}
        </ul>
      </details>
    </section>
  )
}
