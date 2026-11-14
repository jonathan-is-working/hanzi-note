import { useCallback, useEffect, useState } from 'react'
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
import { Dialog, TopBar } from '../m3/components'
import { Icon, type IconName } from '../m3/Icon'
import { useApp } from '../AppContext'

const SKILLS: Array<{ id: 'reading' | 'writing' | 'listening'; label: string; icon: IconName }> = [
  { id: 'reading', label: 'Lecture', icon: 'visibility' },
  { id: 'writing', label: 'Écriture', icon: 'draw' },
  { id: 'listening', label: 'Écoute', icon: 'hearing' },
]
const STATUS_FR: Record<string, string> = { new: 'nouveau', learning: 'apprentissage', review: 'révision', relearning: 'réapprentissage' }

function stateLabel(s: SkillStateRow | undefined, e: EntryRevisionRow, audioOk: boolean) {
  if (!hasMeaning(e)) return 'Bloqué : sens non défini'
  if (s?.skill === 'listening' && !audioOk) return 'Bloqué : audio à vérifier'
  if (!s?.scheduler_card_json) return 'Pas encore introduit'
  const c = F.deserializeCard(s.scheduler_card_json)
  const due = new Date(s.due_at_utc!)
  const when = due <= now() ? 'dû maintenant' : `prochaine le ${due.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`
  return `${STATUS_FR[c.scheduleStatus] ?? c.scheduleStatus} · ${c.reps} révision(s), ${c.lapses} oubli(s) · ${when}`
}

export function EntryScreen({ id }: { id: string }) {
  const { snap, reload, back, toast, replace } = useApp()
  const [entry, setEntry] = useState<EntryRevisionRow | null>(null)
  const [history, setHistory] = useState<Array<EntryRevisionRow & { events: number }>>([])
  const [practice, setPractice] = useState(0)
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const [editing, setEditing] = useState<EntryDraft | null>(null)
  const [dialog, setDialog] = useState<'verify' | 'delete' | 'revise' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const e = await db.getEntry(id)
    setEntry(e)
    if (e) { setHistory(await db.entryHistory(e.entry_id)); setPractice(await db.practiceCount(e.id)) }
    setVoiceName(await getVoiceName())
  }, [id])
  useEffect(() => { void load() }, [load])

  if (!entry) return <><TopBar title={<span className="visually-hidden">Fiche du mot</span>} onBack={back} /><main className="page no-nav" aria-busy="true" /></>
  const states = snap?.states.filter((s) => s.entry_revision_id === entry.id) ?? []
  const audio = snap?.audio.get(entry.id) ?? 'unverified'
  const source = JSON.parse(entry.source_json) as SourceInfo
  const homos = (snap?.entries ?? []).filter((x) => x.entry_id !== entry.entry_id && toneKey(x.pinyin_canonical) === toneKey(entry.pinyin_canonical))
  const archived = entry.archived_at_utc !== null

  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true)
    try { await fn() } catch (e) { toast(`Erreur : ${String((e as Error).message ?? e)}`) } finally { setBusy(false); setDialog(null) }
  }
  const qualify = (status: 'verified' | 'unavailable' | null) => run(async () => {
    const v = snap?.voice
    if (!v) { toast('Choisissez d’abord une voix chinoise dans Paramètres.'); return }
    if (status === null) await db.clearAudioQualification(entry.id, v)
    else await db.setAudioQualification({ ...v, entry_revision_id: entry.id, status, audio_source: 'tts', verified_at_utc: now().toISOString() })
    await reload(); toast(status === 'verified' ? 'Prononciation vérifiée pour cette voix' : status === 'unavailable' ? 'Prononciation marquée incorrecte' : 'Vérification retirée')
  })

  const startEdit = () => setEditing({ simplified: entry.simplified, traditional: entry.traditional ?? '', pinyin: entry.pinyin_canonical, meaning_fr: entry.meaning_fr ?? '', meaning_en: entry.meaning_en ?? '', notes: entry.notes ?? '' })
  const next = editing ? toNewEntry(editing, null) : null
  const substantial = !!next && (toneKey(next.pinyin_canonical) !== toneKey(entry.pinyin_canonical) || (next.meaning_fr ?? '') !== (entry.meaning_fr ?? '') || (next.meaning_en ?? '') !== (entry.meaning_en ?? '') || (next.traditional ?? '') !== (entry.traditional ?? '') || next.simplified !== entry.simplified)
  const dupOfOther = !!next && !!snap?.entries.some((x) => x.id !== entry.id && duplicateKey(x) === duplicateKey(next))

  const saveNotes = run(async () => {
    await db.updateNotes(entry.id, next!.notes); await load(); await reload(); setEditing(null); toast('Notes enregistrées, révisions conservées')
  })
  const createRevision = run(async () => {
    const src: SourceInfo = { ...source, confidence: 'user', edited_fields: [...new Set([...source.edited_fields, 'edited_after_creation'])] }
    const rev = await db.reviseEntry(entry.id, { ...next!, source_json: JSON.stringify(src) })
    await reload(); setEditing(null); toast('Nouvelle révision créée, ancien historique conservé'); replace({ name: 'entry', id: rev.id })
  })
  const del = run(async () => {
    const r = await db.deleteEntry(entry.id)
    await reload(); toast(r === 'archived' ? 'Mot archivé (historique conservé)' : 'Mot supprimé'); back()
  })

  if (editing) return (
    <>
      <TopBar title="Modifier" onBack={() => setEditing(null)} backLabel="Annuler la modification" />
      <main className="page no-nav screen-enter">
        <EntryFields draft={editing} onChange={setEditing} />
        <div className="stack" style={{ marginTop: 16 }} aria-live="polite">
          {substantial && <p className="note body-m" style={{ margin: 0 }}><Icon name="info" size={20} /><span>Lecture, sens ou forme modifiés : les révisions passées ne concernent plus exactement ce mot. Une <b>nouvelle révision</b> sera créée avec des révisions remises à zéro ; l’ancien historique est conservé.</span></p>}
          {dupOfOther && <p className="error-box body-m" style={{ margin: 0 }}>Doublon d’une autre entrée.</p>}
        </div>
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={() => setEditing(null)}>Annuler</button>
          <button className="btn filled m" disabled={busy || dupOfOther || !next?.pinyin_canonical} onClick={substantial ? () => setDialog('revise') : saveNotes}>{substantial ? 'Créer la nouvelle révision' : 'Enregistrer les notes'}</button>
        </div>
      </main>
      <Dialog open={dialog === 'revise'} onClose={() => setDialog(null)} icon="edit" title="Créer une nouvelle révision ?"
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>Annuler</button><button className="btn text s" disabled={busy} onClick={createRevision}>Créer</button></>}>
        Les révisions de « {entry.simplified} » repartiront de zéro pour la nouvelle lecture ou le nouveau sens. L’historique actuel reste consultable.
      </Dialog>
    </>
  )

  return (
    <>
      <TopBar title={<span className="visually-hidden">Fiche de {entry.simplified}</span>} onBack={back} actions={!archived && <>
        <button className="icon-btn" aria-label="Modifier" onClick={startEdit}><Icon name="edit" /></button>
        <button className="icon-btn" aria-label="Supprimer" onClick={() => setDialog('delete')}><Icon name="delete" /></button>
      </>} />
      <main className="page no-nav screen-enter">
        {archived && <p className="note body-m"><Icon name="info" size={20} />Révision archivée : consultation seule.</p>}
        <section className="word-hero">
          <span className="hz-hero" lang="zh-CN" translate="no" style={{ fontSize: [...entry.simplified].length <= 2 ? 96 : [...entry.simplified].length === 3 ? 80 : 60 }}>{entry.simplified}</span>
          <span className="headline-s">{toMarked(entry.pinyin_canonical, ' ')}</span>
          <span className="body-l meaning">{entry.meaning_fr ?? <i className="on-variant">sens français non défini</i>}</span>
          <span className="body-s on-variant">{[entry.traditional && `trad. ${entry.traditional}`, entry.meaning_en && `EN : ${entry.meaning_en}`].filter(Boolean).join(' · ')}</span>
          {entry.notes && <span className="body-m on-variant">{entry.notes}</span>}
          <div className="audio-row"><AudioButton text={entry.simplified} voiceName={voiceName} status={audio} /></div>
        </section>

        <section className="section" aria-labelledby="pron">
          <h2 id="pron" className="title-s on-variant">Prononciation</h2>
          <div className="card stack">
            <p className="body-m" style={{ margin: 0 }}>La synthèse vocale peut se tromper de lecture ou de ton (polyphones, ton neutre, sandhi). Seule une prononciation <b>vérifiée pour la voix actuelle</b> active l’épreuve d’écoute.</p>
            {homos.length > 0 && <p className="body-s on-variant" style={{ margin: 0 }}>Homophones dans le carnet : <span lang="zh-CN" translate="no">{homos.map((h) => h.simplified).join('、')}</span> — acceptés comme réponses à l’écoute.</p>}
            {!snap?.voice && <p className="body-s c-error" style={{ margin: 0 }}>Aucune voix chinoise choisie (Paramètres → Voix).</p>}
            {!archived && (
              <div className="row-wrap">
                <button className="btn tonal s" disabled={busy || !snap?.voice || audio === 'verified'} onClick={() => setDialog('verify')}><Icon name="verified" />Marquer vérifiée…</button>
                <button className="btn text s" disabled={busy || !snap?.voice || audio === 'unavailable'} onClick={qualify('unavailable')}>Incorrecte</button>
                {(audio === 'verified' || audio === 'unavailable') && <button className="btn text s" disabled={busy} onClick={qualify(null)}>Retirer</button>}
              </div>
            )}
          </div>
        </section>

        <section className="section" aria-labelledby="srs">
          <h2 id="srs" className="title-s on-variant">Révisions</h2>
          <ul className="list on-container">
            {SKILLS.map((k) => (
              <li key={k.id}><div className="item static two">
                <Icon name={k.icon} className="lead-icon" />
                <span className="grow"><span className="body-l">{k.label}</span><span className="body-m supporting">{stateLabel(states.find((s) => s.skill === k.id), entry, audio === 'verified')}</span></span>
              </div></li>
            ))}
          </ul>
          <p className="body-s on-variant" style={{ margin: '4px 4px 0' }}>Écriture : rappel manuscrit autoévalué ; ordre des traits non vérifié.</p>
        </section>

        <section className="section" aria-labelledby="strokes">
          <h2 id="strokes" className="title-s on-variant">Tracé</h2>
          <div className="card">
            <StrokeTrainer text={entry.simplified} onPracticeComplete={(ch, mistakes) => { if (!archived) void db.recordPractice(entry.id, ch, mistakes).then(() => setPractice((n) => n + 1)) }} />
          </div>
          <p className="body-s on-variant" style={{ margin: '4px 4px 0' }}>Entraînements guidés terminés : {practice}. Diagnostic seulement, sans effet sur les révisions.</p>
        </section>

        <details className="section">
          <summary className="title-s on-variant"><Icon name="info" size={20} />Provenance et historique</summary>
          <div className="card stack body-m">
            <span>Confiance : <b>{source.confidence}</b>{source.edited_fields.length ? ` · champs modifiés : ${source.edited_fields.join(', ')}` : ''}</span>
            {source.proposal?.sources.map((s, i) => <span key={i} className="body-s on-variant">{s.source_id} {s.source_release} · {s.source_entry_id}</span>)}
            {history.map((h) => <span key={h.id} className="body-s">{new Date(h.created_at_utc).toLocaleDateString('fr-FR')} — {toMarked(h.pinyin_canonical, ' ')} · {h.meaning_fr ?? h.meaning_en ?? '—'} · {h.events} événement(s){h.archived_at_utc ? ' · archivée' : ' · actuelle'}</span>)}
          </div>
        </details>
      </main>

      <Dialog open={dialog === 'verify'} onClose={() => setDialog(null)} icon="verified" title="Prononciation vérifiée ?"
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>Annuler</button><button className="btn text s" disabled={busy} onClick={qualify('verified')}>Oui, vérifiée</button></>}>
        Avez-vous comparé la lecture « {toMarked(entry.pinyin_canonical, ' ')} » à votre cours, votre enseignant ou une source fiable, et est-elle correcte <b>pour cette voix</b> ? Cela active l’épreuve d’écoute de ce mot.
      </Dialog>
      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} icon="delete" title={`Supprimer « ${entry.simplified} » ?`}
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>Annuler</button><button className="btn danger-text s" disabled={busy} onClick={del}>Supprimer</button></>}>
        Si le mot a déjà été révisé, il sera archivé (non effacé) pour préserver l’historique.
      </Dialog>
    </>
  )
}
