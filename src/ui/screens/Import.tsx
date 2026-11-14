import { useState } from 'react'
import { addEntries } from '../../adapters/db'
import { lookup } from '../../adapters/dictionary'
import { duplicateKey, parseImport, suggest, type ImportLine, type Proposal } from '../../domain/lexicon'
import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'
import { emptyDraft, type EntryDraft } from '../components/EntryFields'
import { draftFromProposal, toNewEntry } from '../draft'
import { useApp } from '../AppContext'

interface Row { line: ImportLine; proposals: Proposal[]; selected: number; draft: EntryDraft; include: boolean }

/**
 * FR-FLOW-02 : lignes vides supprimées, ordre préservé, doublons signalés,
 * correction dans l'aperçu, enregistrement après confirmation. Jamais de découpage.
 */
export function ImportScreen() {
  const { snap, reload, back, toast } = useApp()
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const analyze = async () => {
    setBusy(true); setErr(null)
    try {
      const lines = parseImport(text)
      const built: Row[] = []
      for (const line of lines) {
        if (line.error) { built.push({ line, proposals: [], selected: -1, draft: emptyDraft(line.simplified), include: false }); continue }
        const s = await suggest(line.simplified, lookup)
        // Une lecture fournie dans la ligne sélectionne la proposition correspondante, sinon saisie manuelle.
        let idx = s.word.length ? 0 : -1
        if (line.pinyinInput) {
          const wanted = normalizeUserPinyin(line.pinyinInput).toLowerCase()
          idx = s.word.findIndex((p) => p.pinyin_numbered.toLowerCase().replace(/u:/g, 'u:') === wanted)
        }
        const p = s.word[idx] ?? null
        const draft = draftFromProposal(line.simplified, p)
        if (line.pinyinInput) draft.pinyin = line.pinyinInput
        if (line.meaningInput) draft.meaning_fr = line.meaningInput
        built.push({ line, proposals: s.word, selected: idx, draft, include: true })
      }
      setRows(built)
    } catch (e) { setErr(String((e as Error).message ?? e)) } finally { setBusy(false) }
  }

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const existing = new Set((snap?.entries ?? []).map(duplicateKey))
  const keys = (rows ?? []).map((r) => duplicateKey(toNewEntry(r.draft, r.proposals[r.selected] ?? null)))
  const dupState = (i: number) => existing.has(keys[i]!) ? 'déjà dans le carnet' : keys.indexOf(keys[i]!) !== i ? 'doublon dans la liste' : null
  const chosen = (rows ?? []).filter((r, i) => r.include && !r.line.error && !dupState(i) && r.draft.pinyin.trim())

  const save = async () => {
    setBusy(true); setErr(null)
    try {
      const saved = await addEntries(chosen.map((r) => toNewEntry(r.draft, r.proposals[r.selected] ?? null)))
      await reload(); toast(`${saved.length} entrées importées`); back()
    } catch (e) { setErr(`Import annulé, rien n’a été enregistré : ${String((e as Error).message ?? e)}`) } finally { setBusy(false) }
  }

  if (!rows) return (
    <section>
      <h2>Importer une liste</h2>
      <p className="muted small">Un mot par ligne. Facultatif : « 中国 | zhong1 guo2 | Chine » (séparateur | ou tabulation). Aucun mot n’est découpé en caractères ; aucune leçon n’est imposée.</p>
      <textarea className="import" rows={10} lang="zh-CN" value={text} onChange={(e) => setText(e.target.value)} placeholder={'学生\n老师\n中国'} />
      {err && <p className="error">{err}</p>}
      <div className="row"><button className="primary" disabled={busy || !text.trim()} onClick={analyze}>{busy ? 'Analyse…' : 'Analyser'}</button><button onClick={back}>Annuler</button></div>
    </section>
  )

  return (
    <section>
      <h2>Aperçu ({rows.length} lignes)</h2>
      <p className="muted small">Propositions du dictionnaire à vérifier. Corrigez avant de confirmer.</p>
      <ol className="preview">
        {rows.map((r, i) => {
          const dup = dupState(i)
          return (
            <li key={i} className={r.line.error || dup || !r.include ? 'off' : ''}>
              <label className="inc"><input type="checkbox" checked={r.include && !r.line.error} disabled={!!r.line.error} onChange={(e) => update(i, { include: e.target.checked })} /> <span className="hz-s">{r.line.simplified}</span> <span className="muted small">ligne {r.line.lineNo}</span></label>
              {r.line.error && <p className="warn small">{r.line.error}</p>}
              {dup && <p className="warn small">Doublon : {dup}</p>}
              {!r.line.error && (
                <>
                  <select value={r.selected} onChange={(e) => { const idx = Number(e.target.value); update(i, { selected: idx, draft: draftFromProposal(r.line.simplified, r.proposals[idx] ?? null) }) }}>
                    {r.proposals.map((p, j) => <option key={j} value={j}>{toMarked(p.pinyin_numbered, ' ')} — {(p.meaning_fr ?? p.meaning_en ?? '').slice(0, 50)}</option>)}
                    <option value={-1}>Saisie manuelle</option>
                  </select>
                  <div className="inline">
                    <input placeholder="pinyin" value={r.draft.pinyin} onChange={(e) => update(i, { draft: { ...r.draft, pinyin: e.target.value } })} />
                    <input placeholder="sens (français)" value={r.draft.meaning_fr} onChange={(e) => update(i, { draft: { ...r.draft, meaning_fr: e.target.value } })} />
                  </div>
                  {!r.draft.pinyin.trim() && <p className="warn small">Pinyin requis pour importer cette ligne.</p>}
                </>
              )}
            </li>
          )
        })}
      </ol>
      {err && <p className="error">{err}</p>}
      <div className="row sticky">
        <button className="primary" disabled={busy || chosen.length === 0} onClick={save}>Enregistrer {chosen.length} entrée(s)</button>
        <button onClick={() => setRows(null)}>Modifier le texte</button>
      </div>
    </section>
  )
}
