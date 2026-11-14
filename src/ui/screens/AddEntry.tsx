import { useEffect, useState } from 'react'
import { addEntries } from '../../adapters/db'
import { lookup } from '../../adapters/dictionary'
import { duplicateKey, suggest, type Proposal, type Suggestions } from '../../domain/lexicon'
import { EntryFields, emptyDraft, type EntryDraft } from '../components/EntryFields'
import { ProposalList } from '../components/ProposalList'
import { draftFromProposal, draftProblems, toNewEntry } from '../draft'
import { useApp } from '../AppContext'

/** FR-FLOW-01 : saisir un mot complet → choisir/corriger une proposition → enregistrer. */
export function AddEntryScreen({ initialWord }: { initialWord?: string }) {
  const { snap, reload, back, push, toast } = useApp()
  const [word, setWord] = useState(initialWord ?? '')
  const [sugg, setSugg] = useState<Suggestions | null>(null)
  const [selected, setSelected] = useState<Proposal | null>(null)
  const [draft, setDraft] = useState<EntryDraft>(emptyDraft(initialWord))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    const w = word.trim()
    if (!/\p{Script=Han}/u.test(w)) { setSugg(null); return }
    let alive = true
    const t = window.setTimeout(() => {
      suggest(w, lookup).then((s) => { if (!alive) return; setSugg(s); const first = s.word[0] ?? null; setSelected(first); setDraft(draftFromProposal(w, first)) }, (e: unknown) => setErr(String(e)))
    }, 250)
    return () => { alive = false; window.clearTimeout(t) }
  }, [word])

  const choose = (p: Proposal | null) => { setSelected(p); setDraft(draftFromProposal(word.trim(), p, draft.notes)) }
  const entry = toNewEntry(draft, selected)
  const dup = snap?.entries.find((e) => duplicateKey(e) === duplicateKey(entry))
  const problems = draftProblems(draft)
  const blocking = problems.filter((p) => !p.startsWith('Sans sens'))

  const save = async () => {
    setBusy(true); setErr(null)
    try {
      const [rev] = await addEntries([entry])
      await reload(); toast(`« ${rev!.simplified} » enregistré`); back(); push({ name: 'entry', id: rev!.id })
    } catch (e) { setErr(String((e as Error).message ?? e)) } finally { setBusy(false) }
  }

  return (
    <section>
      <h2>Ajouter un mot</h2>
      <input className="bigin" lang="zh-CN" placeholder="Mot complet, ex. 学生" value={word} onChange={(e) => setWord(e.target.value)} autoFocus />
      {sugg && <ProposalList s={sugg} selected={selected} onSelect={choose} />}
      {(sugg || word.trim()) && <EntryFields draft={{ ...draft, simplified: draft.simplified || word.trim() }} onChange={setDraft} />}
      {problems.map((p) => <p key={p} className="warn small">{p}</p>)}
      {dup && <p className="warn">Doublon : même forme, lecture et sens qu’une entrée existante.</p>}
      {err && <p className="error">{err}</p>}
      <div className="row">
        <button className="primary" disabled={busy || blocking.length > 0 || !!dup} onClick={save}>Enregistrer</button>
        <button onClick={back}>Annuler</button>
      </div>
    </section>
  )
}
