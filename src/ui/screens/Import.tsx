import { useState } from 'react'
import { addEntries } from '../../adapters/db'
import { lookup } from '../../adapters/dictionary'
import { duplicateKey, parseImport, suggest, type ImportLine, type Proposal } from '../../domain/lexicon'
import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'
import { emptyDraft, type EntryDraft } from '../components/EntryFields'
import { draftFromProposal, toNewEntry } from '../draft'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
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
      const built: Row[] = []
      for (const line of parseImport(text)) {
        if (line.error) { built.push({ line, proposals: [], selected: -1, draft: emptyDraft(line.simplified), include: false }); continue }
        const s = await suggest(line.simplified, lookup)
        let idx = s.word.length ? 0 : -1
        if (line.pinyinInput) {
          const wanted = normalizeUserPinyin(line.pinyinInput).toLowerCase()
          idx = s.word.findIndex((p) => p.pinyin_numbered.toLowerCase() === wanted)
        }
        const draft = draftFromProposal(line.simplified, s.word[idx] ?? null)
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
      await reload(); toast(`${saved.length} mot(s) ajouté(s) au carnet`); back()
    } catch (e) { setErr(`Import annulé, rien n’a été enregistré : ${String((e as Error).message ?? e)}`) } finally { setBusy(false) }
  }

  if (!rows) return (
    <>
      <TopBar title="Importer une liste" onBack={back} />
      <main className="page no-nav screen-enter">
        <label className="field">
          <span className="body-s">Un mot par ligne</span>
          <textarea className="import" name="words" autoComplete="off" spellCheck={false} rows={10} lang="zh-CN" translate="no" value={text} onChange={(e) => setText(e.target.value)} placeholder={'学生\n老师\n中国 | zhong1 guo2 | Chine…'} style={{ fontSize: 20, lineHeight: '32px' }} />
          <small className="body-s">Facultatif : pinyin et sens séparés par | ou une tabulation. Aucun mot n’est découpé en caractères ; aucune leçon n’est imposée.</small>
        </label>
        {err && <p className="error-box body-m" role="alert">{err}</p>}
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={back}>Annuler</button>
          <button className="btn filled m" disabled={busy || !text.trim()} onClick={analyze}>{busy ? 'Analyse…' : 'Analyser'}</button>
        </div>
      </main>
    </>
  )

  return (
    <>
      <TopBar title={`Aperçu (${rows.length} lignes)`} onBack={() => setRows(null)} backLabel="Modifier le texte" />
      <main className="page no-nav screen-enter">
        <p className="note body-m"><Icon name="info" size={20} />Propositions du dictionnaire à vérifier : corrigez avant d’enregistrer.</p>
        <ol className="list" style={{ marginTop: 16 }}>
          {rows.map((r, i) => {
            const dup = dupState(i)
            return (
              <li key={i} className={`import-row ${r.line.error || dup || !r.include ? 'off' : ''}`}>
                <label className="check-row" style={{ padding: 0 }}>
                  <input type="checkbox" name={`include-${i}`} checked={r.include && !r.line.error} disabled={!!r.line.error} onChange={(e) => update(i, { include: e.target.checked })} />
                  <span className="hz-m" lang="zh-CN" translate="no">{r.line.simplified}</span>
                  <span className="body-s on-variant">ligne {r.line.lineNo}</span>
                </label>
                {r.line.error && <p className="body-s c-error" style={{ margin: 0 }}>{r.line.error}</p>}
                {dup && <p className="body-s c-error" style={{ margin: 0 }}>Doublon : {dup}</p>}
                {!r.line.error && (
                  <>
                    <label className="field"><span className="body-s visually-hidden">Proposition</span>
                      <select name={`proposal-${i}`} value={r.selected} onChange={(e) => { const idx = Number(e.target.value); update(i, { selected: idx, draft: draftFromProposal(r.line.simplified, r.proposals[idx] ?? null) }) }}>
                        {r.proposals.map((p, j) => <option key={j} value={j}>{toMarked(p.pinyin_numbered, ' ')} — {(p.meaning_fr ?? p.meaning_en ?? '').slice(0, 50)}</option>)}
                        <option value={-1}>Saisie manuelle</option>
                      </select>
                    </label>
                    <div className="inline">
                      <label className="field"><span className="body-s visually-hidden">Pinyin</span><input name={`pinyin-${i}`} autoComplete="off" spellCheck={false} placeholder="xue2 sheng5…" value={r.draft.pinyin} onChange={(e) => update(i, { draft: { ...r.draft, pinyin: e.target.value } })} /></label>
                      <label className="field"><span className="body-s visually-hidden">Sens</span><input name={`meaning-${i}`} autoComplete="off" placeholder="sens en français…" value={r.draft.meaning_fr} onChange={(e) => update(i, { draft: { ...r.draft, meaning_fr: e.target.value } })} /></label>
                    </div>
                    {!r.draft.pinyin.trim() && <p className="body-s c-error" style={{ margin: 0 }}>Pinyin requis pour importer cette ligne.</p>}
                  </>
                )}
              </li>
            )
          })}
        </ol>
        {err && <p className="error-box body-m" role="alert">{err}</p>}
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={() => setRows(null)}>Modifier</button>
          <button className="btn filled m" disabled={busy || chosen.length === 0} onClick={save}>Enregistrer {chosen.length}</button>
        </div>
      </main>
    </>
  )
}
