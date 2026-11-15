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
  const [voiceName, setVoiceName] = useState<string | null>(null)
  const [editing, setEditing] = useState<EntryDraft | null>(null)
  const [dialog, setDialog] = useState<'delete' | 'revise' | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const e = await db.getEntry(id)
    setEntry(e)
    setVoiceName(await getVoiceName())
  }, [id])
  useEffect(() => { void load() }, [load])

  if (!entry) return <><TopBar title={<span className="visually-hidden">Fiche du mot</span>} onBack={back} /><main className="page no-nav" aria-busy="true" /></>
  const states = snap?.states.filter((s) => s.entry_revision_id === entry.id) ?? []
  const audio = snap?.audio.get(entry.id) ?? 'unverified'
  const source = JSON.parse(entry.source_json) as SourceInfo
  const archived = entry.archived_at_utc !== null

  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true)
    try { await fn() } catch (e) { toast(`Erreur : ${String((e as Error).message ?? e)}`) } finally { setBusy(false); setDialog(null) }
  }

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
          {entry.traditional && entry.traditional !== entry.simplified && <span className="body-s on-variant" lang="zh-TW" translate="no">{entry.traditional}</span>}
          {entry.notes && <span className="body-m on-variant">{entry.notes}</span>}
          {entry.theme && <span className="chip static" style={{ marginTop: 8 }}>{entry.theme}</span>}
          <div className="audio-row"><AudioButton text={entry.simplified} voiceName={voiceName} status={audio} /></div>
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
        </section>

        <section className="section" aria-labelledby="strokes">
          <h2 id="strokes" className="title-s on-variant">Tracé</h2>
          <div className="card">
            <StrokeTrainer text={entry.simplified} onPracticeComplete={(ch, mistakes) => { if (!archived) void db.recordPractice(entry.id, ch, mistakes) }} />
          </div>
        </section>

      </main>

      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} icon="delete" title={`Supprimer « ${entry.simplified} » ?`}
        actions={<><button className="btn text s" onClick={() => setDialog(null)}>Annuler</button><button className="btn danger-text s" disabled={busy} onClick={del}>Supprimer</button></>}>
        Si le mot a déjà été révisé, il sera archivé (non effacé) pour préserver l’historique.
      </Dialog>
    </>
  )
}
