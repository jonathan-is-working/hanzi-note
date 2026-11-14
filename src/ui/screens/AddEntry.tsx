import { useEffect, useState } from 'react'
import { addEntries } from '../../adapters/db'
import { lookup } from '../../adapters/dictionary'
import { duplicateKey, suggest, type Proposal, type Suggestions } from '../../domain/lexicon'
import { EntryFields, emptyDraft, type EntryDraft } from '../components/EntryFields'
import { ProposalList } from '../components/ProposalList'
import { draftFromProposal, draftProblems, toNewEntry } from '../draft'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

/** FR-FLOW-01 : saisir un mot complet → choisir/corriger une proposition → enregistrer. */
export function AddEntryScreen({ initialWord }: { initialWord?: string }) {
  const { snap, reload, back, replace, toast } = useApp()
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
      await reload(); toast(`« ${rev!.simplified} » ajouté au carnet`); replace({ name: 'entry', id: rev!.id })
    } catch (e) { setErr(`Rien n’a été enregistré : ${String((e as Error).message ?? e)}`) } finally { setBusy(false) }
  }

  return (
    <>
      <TopBar title="Ajouter un mot" onBack={back} />
      <main className="page no-nav screen-enter">
        <label className="field big">
          <span className="body-s">Mot complet en caractères simplifiés</span>
          <input className="bigin" lang="zh-CN" translate="no" name="word" placeholder="Par ex. 学生…" value={word} onChange={(e) => setWord(e.target.value)} autoFocus autoComplete="off" spellCheck={false} />
        </label>
        {sugg && <ProposalList s={sugg} selected={selected} onSelect={choose} />}
        {(sugg || word.trim()) && (
          <section className="section">
            <h2 className="title-s on-variant">Fiche à enregistrer</h2>
            <EntryFields draft={{ ...draft, simplified: draft.simplified || word.trim() }} onChange={setDraft} />
          </section>
        )}
        <div className="stack" style={{ marginTop: 16 }} aria-live="polite">
          {problems.map((p) => <p key={p} className="note body-m" style={{ margin: 0 }}><Icon name="info" size={20} />{p}</p>)}
          {dup && <p className="error-box body-m" style={{ margin: 0 }}>Doublon : même forme, lecture et sens qu’une entrée existante.</p>}
          {err && <p className="error-box body-m" role="alert" style={{ margin: 0 }}>{err}</p>}
        </div>
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={back}>Annuler</button>
          <button className="btn filled m" disabled={busy || blocking.length > 0 || !!dup || !word.trim()} onClick={save}>Enregistrer</button>
        </div>
      </main>
    </>
  )
}
