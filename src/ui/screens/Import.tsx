import { Fragment, useState } from 'react'
import { addEntries } from '../../adapters/db'
import { DocumentPicker, isCancelled } from '../../adapters/documents'
import { lookup, lookupByPinyin, lookupByTranslation, translationRank } from '../../adapters/dictionary'
import { parseWordsJson } from '../../domain/importJson'
import { duplicateKey, parseImport, suggest, type ImportLine, type Proposal } from '../../domain/lexicon'
import { normalizeUserPinyin, toMarked } from '../../domain/pinyin'
import { emptyDraft, type EntryDraft } from '../components/EntryFields'
import { draftFromProposal, toNewEntry } from '../draft'
import { meaningField, meaningOf, t } from '../../i18n'
import { TopBar } from '../m3/components'
import { Icon } from '../m3/Icon'
import { useApp } from '../AppContext'

interface Row { line: ImportLine; proposals: Proposal[]; selected: number; draft: EntryDraft; include: boolean; theme?: string }

/**
 * FR-FLOW-02: blank lines dropped, order kept, duplicates flagged,
 * fixes in the preview, saved after confirmation. Never splits words.
 */
export function ImportScreen() {
  const { snap, reload, back, toast } = useApp()
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [theme, setTheme] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])

  /** Line-by-line list (text) or "hanzinote-words" JSON (auto-detected). */
  const analyze = async (source = text) => {
    setBusy(true); setErr(null); setWarnings([])
    try {
      const trimmed = source.trim()
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) { await analyzeJson(trimmed); return }
      const built: Row[] = []
      for (const line of parseImport(source)) {
        if (line.error) { built.push({ line, proposals: [], selected: -1, draft: emptyDraft(line.simplified), include: false }); continue }
        const s = await suggest(line.simplified, lookup)
        let idx = s.word.length ? 0 : -1
        if (line.pinyinInput) {
          const wanted = normalizeUserPinyin(line.pinyinInput).toLowerCase()
          idx = s.word.findIndex((p) => p.pinyin_numbered.toLowerCase() === wanted)
        }
        const draft = draftFromProposal(line.simplified, s.word[idx] ?? null)
        if (line.pinyinInput) draft.pinyin = line.pinyinInput
        if (line.meaningInput) draft[meaningField()] = line.meaningInput
        built.push({ line, proposals: s.word, selected: idx, draft, include: true })
      }
      setRows(built)
    } catch (e) { setErr(String((e as Error).message ?? e)) } finally { setBusy(false) }
  }

  const analyzeJson = async (json: string) => {
    const parsed = parseWordsJson(json)
    if (!parsed.ok) { setErr(parsed.errors.join(' · ')); return }
    if (parsed.list.theme) setTheme(parsed.list.theme)
    setWarnings(parsed.warnings)
    const built: Row[] = []
    for (const [i, w] of parsed.list.words.entries()) {
      const line: ImportLine = { lineNo: i + 1, raw: JSON.stringify(w), simplified: w.hanzi ?? '', pinyinInput: w.pinyin, meaningInput: w.translation, error: null }
      let field = meaningField()
      let proposals = w.hanzi ? (await suggest(w.hanzi, lookup)).word : w.pinyin ? await lookupByPinyin(w.pinyin) : []
      if (!w.hanzi && !w.pinyin) { const r = await lookupByTranslation(w.translation!); proposals = r.proposals; field = r.language === 'fr' ? 'meaning_fr' : 'meaning_en' }
      // Translation given: proposals whose meaning contains it go first.
      if (w.translation) { const rank = (p: Proposal) => translationRank(p[field], w.translation!); proposals = [...proposals].sort((a, b) => rank(a) - rank(b)) }
      let idx = proposals.length ? 0 : -1
      if (w.hanzi && w.pinyin) { const want = normalizeUserPinyin(w.pinyin).toLowerCase(); const j = proposals.findIndex((p) => p.pinyin_numbered.toLowerCase() === want); if (j >= 0) idx = j }
      if (!w.hanzi && idx < 0) { built.push({ line: { ...line, simplified: w.pinyin ?? w.translation ?? '', error: t('import.notFound') }, proposals: [], selected: -1, draft: emptyDraft(), include: false, theme: w.theme }); continue }
      const draft = draftFromProposal(w.hanzi ?? '', proposals[idx] ?? null)
      if (w.pinyin && (w.hanzi || idx < 0)) draft.pinyin = w.pinyin
      if (w.translation) draft[field] = w.translation
      built.push({ line, proposals, selected: idx, draft, include: true, theme: w.theme })
    }
    setRows(built)
  }

  const pickFile = async () => {
    try { const f = await DocumentPicker.openDocument({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] }); setText(f.content); await analyze(f.content) }
    catch (e) { if (!isCancelled(e)) setErr(String((e as Error).message ?? e)) }
  }

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const existing = new Set((snap?.entries ?? []).map(duplicateKey))
  const keys = (rows ?? []).map((r) => duplicateKey(toNewEntry(r.draft, r.proposals[r.selected] ?? null)))
  const dupState = (i: number) => existing.has(keys[i]!) ? t('import.inNotebook') : keys.indexOf(keys[i]!) !== i ? t('import.dupInList') : null
  const chosen = (rows ?? []).filter((r, i) => r.include && !r.line.error && !dupState(i) && r.draft.pinyin.trim())

  const save = async () => {
    setBusy(true); setErr(null)
    try {
      const saved = await addEntries(chosen.map((r) => toNewEntry(r.draft, r.proposals[r.selected] ?? null, r.theme ?? (theme.trim() || null))))
      await reload(); toast(t('import.saved', { n: saved.length })); back()
    } catch (e) { setErr(t('import.saveFailed', { error: String((e as Error).message ?? e) })) } finally { setBusy(false) }
  }

  if (!rows) return (
    <>
      <TopBar title={t('import.title')} onBack={back} />
      <main className="page no-nav screen-enter">
        <label className="field">
          <span className="body-s">{t('import.oneWordPerLine')}</span>
          <textarea className="import" name="words" autoComplete="off" spellCheck={false} rows={10} lang="zh-CN" translate="no" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('import.placeholder')} style={{ fontSize: 20, lineHeight: '32px' }} />
          <small className="body-s">{t('import.hint')}</small>
        </label>
        <label className="field" style={{ marginTop: 16 }}><span className="body-s">{t('common.optional', { label: t('import.theme') })}</span><input name="theme" autoComplete="off" placeholder={t('import.themePlaceholder')} value={theme} onChange={(e) => setTheme(e.target.value)} /></label>
        <button className="btn tonal s" style={{ marginTop: 12 }} onClick={() => void pickFile()}><Icon name="upload" />{t('import.pickFile')}</button>
        {err && <p className="error-box body-m" role="alert">{err}</p>}
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={back}>{t('common.cancel')}</button>
          <button className="btn filled m" disabled={busy || !text.trim()} onClick={() => void analyze()}>{busy ? t('import.analyzing') : t('import.analyze')}</button>
        </div>
      </main>
    </>
  )

  return (
    <>
      <TopBar title={t('import.preview', { n: rows.length })} onBack={() => setRows(null)} backLabel={t('import.editText')} />
      <main className="page no-nav screen-enter">
        {rows.some((r) => !r.theme) && <label className="field"><span className="body-s">{t('import.theme')}</span><input name="theme" autoComplete="off" placeholder={t('import.noTheme')} value={theme} onChange={(e) => setTheme(e.target.value)} /></label>}
        {warnings.map((w) => <p key={w} className="body-s on-variant" style={{ margin: '8px 4px 0' }}>{w}</p>)}
        <ol className="list" style={{ marginTop: 16 }}>
          {rows.map((r, i) => {
            const dup = dupState(i)
            return (
              <Fragment key={i}>
              {r.theme && r.theme !== rows[i - 1]?.theme && <li className="title-s" style={{ listStyle: 'none', padding: '16px 4px 8px' }}>{r.theme}</li>}
              <li className={`import-row ${r.line.error || dup || !r.include ? 'off' : ''}`}>
                <label className="check-row" style={{ padding: 0 }}>
                  <input type="checkbox" name={`include-${i}`} checked={r.include && !r.line.error} disabled={!!r.line.error} onChange={(e) => update(i, { include: e.target.checked })} />
                  <span className="hz-m" lang="zh-CN" translate="no">{r.draft.simplified || r.line.simplified}</span>
                  <span className="body-s on-variant">{t(r.line.raw.startsWith('{') ? 'import.word' : 'import.line', { n: r.line.lineNo })}</span>
                </label>
                {r.line.error && <p className="body-s c-error" style={{ margin: 0 }}>{r.line.error}</p>}
                {dup && <p className="body-s c-error" style={{ margin: 0 }}>{t('import.duplicate', { reason: dup })}</p>}
                {!r.line.error && (
                  <>
                    <label className="field"><span className="body-s visually-hidden">{t('import.proposal')}</span>
                      <select name={`proposal-${i}`} value={r.selected} onChange={(e) => { const idx = Number(e.target.value); update(i, { selected: idx, draft: draftFromProposal(r.line.simplified, r.proposals[idx] ?? null) }) }}>
                        {r.proposals.map((p, j) => <option key={j} value={j}>{r.line.simplified ? '' : `${p.simplified} · `}{toMarked(p.pinyin_numbered, ' ')} — {(meaningOf(p) ?? '').slice(0, 50)}</option>)}
                        <option value={-1}>{t('proposals.manual')}</option>
                      </select>
                    </label>
                    <div className="inline">
                      <label className="field"><span className="body-s visually-hidden">{t('field.pinyin')}</span><input name={`pinyin-${i}`} autoComplete="off" spellCheck={false} placeholder="xue2 sheng5…" value={r.draft.pinyin} onChange={(e) => update(i, { draft: { ...r.draft, pinyin: e.target.value } })} /></label>
                      <label className="field"><span className="body-s visually-hidden">{t('import.meaning')}</span><input name={`meaning-${i}`} autoComplete="off" placeholder={t('import.meaningPlaceholder')} value={r.draft[meaningField()]} onChange={(e) => update(i, { draft: { ...r.draft, [meaningField()]: e.target.value } })} /></label>
                    </div>
                    {!r.draft.pinyin.trim() && <p className="body-s c-error" style={{ margin: 0 }}>{t('import.pinyinRequired')}</p>}
                  </>
                )}
              </li>
              </Fragment>
            )
          })}
        </ol>
        {err && <p className="error-box body-m" role="alert">{err}</p>}
        <div className="sticky-actions btn-group">
          <button className="btn outlined m" onClick={() => setRows(null)}>{t('common.edit')}</button>
          <button className="btn filled m" disabled={busy || chosen.length === 0} onClick={save}>{t('import.save', { n: chosen.length })}</button>
        </div>
      </main>
    </>
  )
}
