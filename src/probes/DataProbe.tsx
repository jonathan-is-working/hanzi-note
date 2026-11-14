import { useState } from 'react'
import * as db from '../adapters/db'
import { DocumentPicker } from '../adapters/documents'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalContent, validateBackup, type Backup, type ReviewEventRow } from '../domain/backup'
import * as F from '../domain/fsrs'
import golden from '../domain/fixtures/fsrs-golden.json'
import { log } from './log'

/** P4 SQLite (SP-C) · P5 FSRS v6 en WebView (SP-D) · P6 export/restore. */
const REV_ID = '5a1e0000-0000-4000-8000-000000000001'
const ENTRY_ID = '5a1e0000-0000-4000-8000-000000000002'
const SKILL = 'reading'

function localMeta(now: Date) {
  const off = -now.getTimezoneOffset()
  const local = new Date(now.getTime() + off * 60_000).toISOString().slice(0, 10)
  return { local_date: local, tz_offset_minutes: off }
}

async function ensureEntry() {
  if ((await db.count('entry_revision', 'WHERE id = ?', [REV_ID])) > 0) return
  const s = await F.createScheduler()
  const now = new Date()
  const card = F.serializeCard(F.newCard(s, now))
  const base = { scheduler_library_version: F.SCHEDULER_LIBRARY_VERSION, scheduler_model: F.SCHEDULER_MODEL, scheduler_config_id: F.SCHEDULER_CONFIG_ID, updated_at_utc: now.toISOString() }
  await db.insertEntryWithStates(
    { id: REV_ID, entry_id: ENTRY_ID, simplified: '学生', traditional: '學生', pinyin_canonical: 'xue2 sheng5', meaning_fr: 'étudiant', meaning_en: 'student', notes: null, source_json: JSON.stringify({ source_id: 'm0-probe', confidence: 'user' }), created_at_utc: now.toISOString(), archived_at_utc: null },
    (['reading', 'listening', 'writing'] as const).map((skill) => ({ ...base, entry_revision_id: REV_ID, skill, availability: skill === 'listening' ? 'blocked_audio' : 'active', scheduler_card_json: card, due_at_utc: now.toISOString() })),
  )
}

/** Construit une révision réelle (scheduler + état persistant) sans l'écrire. */
async function buildReview(grade: F.Grade, eventId = crypto.randomUUID()) {
  const state = await db.getSkillState(REV_ID, SKILL)
  if (!state?.scheduler_card_json) throw new Error('état absent')
  const s = await F.createScheduler()
  const now = new Date()
  const next = F.reviewCard(s, F.deserializeCard(state.scheduler_card_json), grade, now)
  const event: ReviewEventRow = {
    id: eventId, session_id: SESSION, entry_revision_id: REV_ID, skill: SKILL, exercise_type: 'm0_probe', evaluation_method: 'self_assessment',
    rating: grade, autonomy_declared: 1, solution_revealed_early: 0, reviewed_at_utc: now.toISOString(), ...localMeta(now),
    scheduler_library_version: F.SCHEDULER_LIBRARY_VERSION, scheduler_model: F.SCHEDULER_MODEL, schema_version: db.SCHEMA_VERSION,
  }
  return { event, newState: { scheduler_card_json: F.serializeCard(next), due_at_utc: next.dueAt.toISOString(), updated_at_utc: now.toISOString() }, reps: next.reps }
}
const SESSION = crypto.randomUUID()

/** Invariant crash-safety : reps de la carte persistée == nombre d'événements. */
async function checkInvariant(label: string) {
  const state = await db.getSkillState(REV_ID, SKILL)
  const events = await db.count('review_event', 'WHERE entry_revision_id = ? AND skill = ?', [REV_ID, SKILL])
  const reps = state?.scheduler_card_json ? F.deserializeCard(state.scheduler_card_json).reps : -1
  const ok = reps === events
  log('P4', ok ? 'PASS' : 'FAIL', `invariant reps == événements (${label})`, { reps, events, due: state?.due_at_utc })
  return ok
}

export function DataProbe() {
  const [busy, setBusy] = useState(false)
  const run = (name: string, fn: () => Promise<void>) => async () => {
    setBusy(true)
    try { await fn() } catch (e) { log(name, 'FAIL', 'exception', String((e as Error).message ?? e)) } finally { setBusy(false) }
  }

  const init = run('P4', async () => {
    await db.openDb(); await ensureEntry()
    log('P4', 'PASS', 'base ouverte et migrée', { schema: await db.schemaVersion(), events: await db.count('review_event') })
    await checkInvariant('ouverture')
  })

  const reviewOnce = run('P4', async () => {
    const r = await buildReview('good')
    const res = await db.recordReview(r.event, r.newState)
    log('P4', res === 'committed' ? 'PASS' : 'FAIL', `révision ${res}`, { eventId: r.event.id })
    await checkInvariant('après révision')
  })

  const doubleTap = run('P4', async () => {
    const r = await buildReview('good')
    const before = await db.count('review_event')
    const results = await Promise.allSettled([db.recordReview(r.event, r.newState), db.recordReview(r.event, r.newState)])
    const third = await db.recordReview(r.event, r.newState)
    const added = (await db.count('review_event')) - before
    log('P4', added === 1 && third === 'duplicate' ? 'PASS' : 'FAIL', 'double tap même event_id', { added, results: results.map((x) => (x.status === 'fulfilled' ? x.value : String(x.reason))), third })
    await checkInvariant('après double tap')
  })

  const injected = run('P4', async () => {
    const before = await db.count('review_event')
    const r = await buildReview('again')
    let threw = false
    try { await db.recordReview(r.event, r.newState, { injectFailure: true }) } catch { threw = true }
    const after = await db.count('review_event')
    log('P4', threw && after === before ? 'PASS' : 'FAIL', 'échec 2e requête (executeTransaction) → rollback complet', { threw, before, after })
    const r2 = await buildReview('again')
    let info: unknown = null
    try { await db.recordReviewExplicitTx(r2.event, true) } catch (e) { info = { message: (e as Error).message, txWasActiveAfterFailure: (e as { txWasActiveAfterFailure?: boolean }).txWasActiveAfterFailure } }
    const after2 = await db.count('review_event')
    log('P4', info !== null && after2 === before ? 'PASS' : 'FAIL', 'échec 2e requête (begin/run/commit, issue #700) → rollback', { after2, before, info })
    await checkInvariant('après échecs injectés')
  })

  const crashLoop = run('P4', async () => {
    log('P4', 'INFO', 'boucle de 400 révisions démarrée — tuer l’app pendant la boucle puis relancer et « Ouvrir / migrer »')
    for (let i = 0; i < 400; i++) {
      const r = await buildReview((['again', 'hard', 'good', 'easy'] as const)[i % 4]!)
      await db.recordReview(r.event, r.newState)
      if (i % 50 === 0) console.log(`M0|P4|INFO|boucle i=${i}`)
    }
    await checkInvariant('fin de boucle')
  })

  const fsrsGolden = run('P5', async () => {
    const steps = await F.runGoldenSequence()
    const same = JSON.stringify(steps) === JSON.stringify(golden)
    log('P5', same ? 'PASS' : 'FAIL', 'séquence FSRS WebView == golden Node', same ? { steps: steps.length } : { webview: steps, golden })
    const s = await F.createScheduler()
    log('P5', 'INFO', 'scheduler', { library: F.SCHEDULER_LIBRARY_VERSION, model: F.SCHEDULER_MODEL, weights: s.config.weights.length, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, offsetMin: -new Date().getTimezoneOffset() })
  })

  const exportBackup = run('P6', async () => {
    const content = await db.dumpAll()
    const backup: Backup = { format: BACKUP_FORMAT, format_version: BACKUP_FORMAT_VERSION, exported_at_utc: new Date().toISOString(), schema_version: await db.schemaVersion(), ...content }
    const text = JSON.stringify(backup)
    const res = await DocumentPicker.createDocument({ filename: `hanzinote-backup-${backup.exported_at_utc.slice(0, 10)}.json`, mimeType: 'application/json', content: text })
    log('P6', 'PASS', 'export écrit', { uri: res.uri, bytes: res.bytes, events: content.review_events.length, fingerprint: await sha256(canonicalContent(content)) })
  })

  const importBackup = run('P6', async () => {
    const picked = await DocumentPicker.openDocument({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] })
    const v = validateBackup(picked.content, db.SCHEMA_VERSION)
    const before = await db.dumpAll()
    if (!v.ok) {
      const unchanged = canonicalContent(before) === canonicalContent(await db.dumpAll())
      log('P6', unchanged ? 'PASS' : 'FAIL', 'fichier invalide rejeté, base inchangée', { name: picked.name, errors: v.errors.slice(0, 5), unchanged })
      return
    }
    if (!(await db.isBlank())) { log('P6', 'INFO', 'base non vierge : restauration refusée (P0). Effacer les données de l’app puis réessayer.'); return }
    await db.restoreIntoBlank(v.backup)
    const fileFp = await sha256(canonicalContent(v.backup)), dbFp = await sha256(canonicalContent(await db.dumpAll()))
    log('P6', fileFp === dbFp ? 'PASS' : 'FAIL', 'restauration sur base vierge', { name: picked.name, fileFp, dbFp, events: v.backup.review_events.length })
    await checkInvariant('après restauration')
  })

  const wipe = run('P4', async () => { await db.wipeForProbe(); log('P4', 'INFO', 'base vidée (banc d’essai)') })

  return (
    <section>
      <h2>P4 · SQLite  ·  P5 · FSRS  ·  P6 · Sauvegarde</h2>
      <div className="row">
        <button disabled={busy} onClick={init}>Ouvrir / migrer</button>
        <button disabled={busy} onClick={reviewOnce}>Révision Good</button>
        <button disabled={busy} onClick={doubleTap}>Double tap</button>
        <button disabled={busy} onClick={injected}>Échecs injectés</button>
        <button disabled={busy} onClick={crashLoop}>Boucle crash</button>
      </div>
      <div className="row">
        <button disabled={busy} onClick={fsrsGolden}>FSRS golden</button>
        <button disabled={busy} onClick={exportBackup}>Exporter</button>
        <button disabled={busy} onClick={importBackup}>Importer</button>
        <button disabled={busy} onClick={wipe}>Vider base</button>
      </div>
    </section>
  )
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}
