// Tests d'acceptation P0 (URD §10) exécutés dans l'app réelle sur émulateur/appareil adb.
// Prérequis : APK construit avec VITE_E2E=1 (scripts/android-debug.sh), mode avion géré ici.
// Usage : node scripts/e2e/acceptance.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as T from './lib.mjs'

const DAY = 86_400_000
let dayOffset = 0
const hn = (expr) => T.js(`(async()=>{const {clock,services,db}=window.__hn;${expr}})()`)
async function setDay(d) {
  dayOffset = d
  await T.waitFor('!!window.__hn')
  await hn(`clock.setClockOffsetForE2E(${d * DAY}); return true`)
  await T.js(`document.dispatchEvent(new Event('visibilitychange')); true`)
  await T.sleep(400)
}
async function restartKeepDay() { await T.restart(); await setDay(dayOffset) }
const entryBy = (simplified) => hn(`return (await db.listEntries()).filter(e=>e.simplified===${JSON.stringify(simplified)})`)
const stateOf = (revId, skill) => hn(`return await db.getSkillState(${JSON.stringify(revId)}, ${JSON.stringify(skill)})`)
const eventCount = () => hn(`return (await db.dumpAll()).review_events.length`)
async function home() { await tab('Aujourd’hui') }
async function tab(name) {
  for (let i = 0; i < 12; i++) {
    if (await T.js(`!!document.querySelector('.navbar')`)) { await T.click(name, { exact: true }); return }
    if (await T.js(`!!document.querySelector('main.review')`)) { await T.click('', { selector: 'button[aria-label="Quitter la séance"]' }); await T.sleep(400); if ((await T.text()).includes('Quitter sans noter')) await T.click('Quitter sans noter'); continue }
    await T.js('history.back();true'); await T.sleep(350)
  }
}
async function openEntry(simplified) {
  await tab('Carnet')
  await T.waitFor(`[...document.querySelectorAll('.entries li .hz')].some(e=>e.textContent===${JSON.stringify(simplified)})`)
  await T.js(`[...document.querySelectorAll('.entries li')].find(li=>li.querySelector('.hz').textContent===${JSON.stringify(simplified)}).querySelector('button').click();true`)
  await T.waitFor(`document.querySelector('.hz-hero')?.textContent===${JSON.stringify(simplified)}`)
}

/** Ajoute un mot : choisit la proposition dont le texte contient `pick` (ou la 1re). */
async function addWord(word, { pick = null, manual = null } = {}) {
  await tab('Carnet'); await T.click('Ajouter un mot', { selector: 'button.fab' })
  await T.fill('input.bigin', word)
  await T.waitFor(`document.querySelectorAll('.proposal').length>0`, 8000)
  if (manual) {
    await T.js(`[...document.querySelectorAll('.proposal')].find(l=>l.textContent.includes('Saisie manuelle')).querySelector('input').click();true`)
    await T.sleep(200)
    await T.fill('.fields input', manual.pinyin, 1)
    await T.fill('.fields textarea', manual.meaning, 0)
  } else if (pick) {
    await T.js(`[...document.querySelectorAll('.proposal')].find(l=>l.textContent.includes(${JSON.stringify(pick)})).querySelector('input').click();true`)
    await T.sleep(200)
  }
  await T.click('Enregistrer', { exact: true })
  await T.waitFor(`document.querySelector('.hz-hero')?.textContent===${JSON.stringify(word)}`)
}

// ------------------------------------------------------------ séance générique
const skillOf = async () => T.js(`(document.querySelector('.topbar h1')?.textContent??'')`)
async function drawScribble(zones = 2) {
  const r = await T.js(`(()=>{const c=document.querySelector('.canvas');c.scrollIntoView({block:'center'});return true})()`)
  await T.sleep(300)
  const b = await T.js(`(()=>{const r=document.querySelector('.canvas').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()`)
  const cw = b.w / zones
  for (let z = 0; z < zones; z++) {
    T.touchStroke(T.densify([[b.l + z * cw + cw * 0.2, b.t + b.h * 0.3], [b.l + z * cw + cw * 0.8, b.t + b.h * 0.3]], 8))
    T.touchStroke(T.densify([[b.l + z * cw + cw * 0.5, b.t + b.h * 0.15], [b.l + z * cw + cw * 0.5, b.t + b.h * 0.85]], 8))
  }
  return r
}
/** Exécute toute la séance en notant `grader(skill, entryText)` → 'good' | 'again' | ... */
async function runSession(grader = () => 'good', onItem = async () => {}) {
  await home()
  if (!(await T.isEnabled('Réviser'))) return { count: 0, skills: [] }
  await T.click('Réviser')
  const skills = []
  for (let n = 0; n < 40; n++) {
    await T.waitFor(`document.body.innerText.includes('Séance terminée') || !!document.querySelector('main.review')`)
    if ((await T.text()).includes('Séance terminée')) break
    const label = await skillOf()
    const skill = label.includes('Lecture') ? 'reading' : label.includes('Écoute') ? 'listening' : 'writing'
    skills.push(skill)
    const g = grader(skill, label)
    await onItem(skill, label)
    if (skill === 'writing') {
      if (g === 'again-reveal') { await T.click('Voir la réponse') }
      else { await drawScribble(await T.js(`document.querySelectorAll('.canvas .grid').length`)); await T.click('J’ai terminé') }
      if (g !== 'again-reveal' && g !== 'again') { await T.check('Tous les caractères'); await T.check('Forme globale') }
      await clickGrade(g === 'again-reveal' ? 'again' : g)
      await T.waitText('Note enregistrée'); await T.click('Suivant', { exact: true })
    } else {
      if (await T.isEnabled('Révéler')) await T.click('Révéler')
      if (g !== 'again') { await T.check(skill === 'reading' ? 'J’avais le bon sens' : 'J’ai identifié'); if (skill === 'reading') await T.check('J’avais la bonne lecture') }
      await clickGrade(g)
      if (g === 'again') { await T.waitText('Note enregistrée'); await T.click('Suivant', { exact: true }) }
    }
    await T.sleep(300)
  }
  await T.click('Retour', { exact: true }).catch(() => {})
  return { count: skills.length, skills }
}
async function clickGrade(g) {
  const label = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' }[g]
  await T.click(label)
  if (g === 'easy') await T.click(label)
}

// ------------------------------------------------------------ scénarios
async function main() {
  T.airplane(true)
  T.sh('rm -f /sdcard/Download/hanzinote-* /sdcard/Download/zz-invalide.json')
  await T.freshInstall()
  await setDay(0)
  const device = { model: T.adb('shell', 'getprop', 'ro.product.model'), android: T.adb('shell', 'getprop', 'ro.build.version.release'), sdk: T.adb('shell', 'getprop', 'ro.build.version.sdk'), webview: await T.js('navigator.userAgent'), airplane: T.sh('settings get global airplane_mode_on') }
  console.log('appareil', device)
  console.log('calibration', await T.calibrate())

  // AT-01
  await T.waitText('Votre carnet est vide')
  await T.restart()
  await T.waitText('Votre carnet est vide')
  T.record('AT-01', true, 'ouvre Aujourd’hui sans compte ni backend, après redémarrage, en mode avion')
  await setDay(0)

  // Voix : la 1re visite des paramètres choisit une voix chinoise locale.
  await T.click('', { selector: 'button[aria-label="Paramètres"]' })
  await T.waitText('Voix (synthèse')
  await T.sleep(1500)
  const voice = await hn(`return await services.getVoiceName()`)
  const voices = await T.js(`[...document.querySelectorAll('section')].find(c=>c.textContent.includes('Voix (synthèse'))?.innerText`)
  console.log('voix', voice, '\n', voices)
  await T.js('history.back();true'); await T.sleep(300)

  // AT-02
  await tab('Carnet'); await T.click('', { selector: 'button[aria-label="Importer une liste"]' })
  await T.fill('textarea.import', '学生\n\n老师\n中国\n')
  await T.click('Analyser'); await T.waitText('Aperçu (3 lignes)')
  await T.click('Enregistrer 3')
  await T.waitFor(`document.body.innerText.includes('3 / 3 entrées')`)
  let entries = await hn(`return (await db.listEntries()).map(e=>e.simplified+'|'+e.pinyin_canonical+'|'+e.meaning_fr)`)
  let states = await hn(`return (await db.listStates()).length`)
  await openEntry('中国'); await T.click('', { selector: 'button[aria-label="Modifier"]' })
  await T.fill('.fields textarea', 'Chine (pays)', 0)
  await T.waitText('Lecture, sens ou forme modifiés'); await T.click('Créer la nouvelle révision'); await T.click('Créer', { exact: true })
  await T.waitText('Chine (pays)')
  await restartKeepDay()
  const after = await hn(`return (await db.listEntries()).map(e=>e.simplified+'|'+e.meaning_fr)`)
  const zg = (await entryBy('中国'))[0]
  const hist = await hn(`return (await db.entryHistory(${JSON.stringify(zg.entry_id)})).length`)
  T.record('AT-02', entries.length === 3 && states === 9 && after.length === 3 && after.includes('中国|Chine (pays)') && hist === 2 && !after.some((x) => x.startsWith('学|')),
    { importées: entries, etats_srs: states, apres_redemarrage: after, revisions_中国: hist })

  // AT-03
  await tab('Carnet'); await T.click('Ajouter un mot', { selector: 'button.fab' }); await T.fill('input.bigin', '行')
  await T.waitFor(`document.querySelectorAll('.proposal').length>=4`)
  const props行 = await T.js(`[...document.querySelectorAll('.proposal')].map(l=>l.innerText.split('\\n')[0])`)
  await T.js('history.back();true'); await T.sleep(300)
  await addWord('行', { pick: 'marcher' })
  await addWord('行', { pick: 'rangée' })
  await addWord('银行'); await addWord('重庆')
  const xing = (await entryBy('行')).map((e) => e.pinyin_canonical).sort()
  const yh = (await entryBy('银行'))[0], cq = (await entryBy('重庆'))[0]
  T.record('AT-03', props行.length >= 4 && xing.join() === 'hang2,xing2' && yh.pinyin_canonical === 'yin2 hang2' && cq.pinyin_canonical === 'Chong2 qing4',
    { propositions_行: props行, entrees_行: xing, 银行: yh.pinyin_canonical, 重庆: cq.pinyin_canonical })

  // AT-05
  await addWord('𪛖', { manual: { pinyin: 'xx1', meaning: 'test absent' } })
  await T.waitText('Tracé indisponible')
  const txt = await T.text()
  await T.click('', { selector: 'button[aria-label="Supprimer"]' }); await T.click('Supprimer', { exact: true })
  T.record('AT-05', txt.includes('Tracé indisponible pour ce caractère') && !/Terminé (sans|·)/.test(txt), 'ressource absente → « Tracé indisponible », ni animation ni quiz')

  // ---------------- Jour 0 : 5 introductions Reading ; AT-11 double tap
  const ev0 = await eventCount()
  await home(); await T.click('Réviser')
  await T.waitFor(`!!document.querySelector('main.review')`)
  await T.click('Révéler'); await T.check('J’avais le bon sens'); await T.check('J’avais la bonne lecture')
  await T.js(`(()=>{const b=[...document.querySelectorAll('.grade')].find(b=>b.textContent.startsWith('Good'));b.click();b.click();return true})()`)
  await T.sleep(1500)
  const evAfterDouble = await eventCount()
  T.record('AT-11a', evAfterDouble - ev0 === 1, { evenements_ajoutes_par_double_tap: evAfterDouble - ev0 })
  await T.click('', { selector: 'button[aria-label="Quitter la séance"]' }); await T.sleep(500); if ((await T.text()).includes('Quitter sans noter')) await T.click('Quitter sans noter'); await T.sleep(500)
  const day0 = await runSession(() => 'good')
  const 学生 = (await entryBy('学生'))[0]
  const r0 = await stateOf(学生.id, 'reading')
  await restartKeepDay()
  const r0b = await stateOf(学生.id, 'reading')
  T.record('AT-11b', JSON.stringify(r0) === JSON.stringify(r0b), { due_avant: r0?.due_at_utc, due_apres_relance: r0b?.due_at_utc })
  console.log('jour 0', day0)

  // ---------------- Jour 1 : Writing (AT-06, AT-07, AT-08), AT-09
  await setDay(1)
  const readingBefore = await stateOf(学生.id, 'reading')
  let at06 = null, at07 = null
  await home(); await T.click('Réviser')
  for (let n = 0; n < 20; n++) {
    await T.waitFor(`document.body.innerText.includes('Séance terminée') || !!document.querySelector('main.review')`)
    if ((await T.text()).includes('Séance terminée')) break
    const label = await skillOf()
    if (!label.includes('Écriture')) { await T.click('Révéler'); await T.check('J’avais le bon sens'); await T.check('J’avais la bonne lecture'); await clickGrade('good'); continue }
    const prompt = await T.js(`document.querySelector('.answer-box').innerText`)
    const target = (await hn(`return (await db.listEntries()).find(e=>${JSON.stringify(prompt)}.includes(e.meaning_fr??'\\u0000'))?.simplified`)) ?? ''
    if (target === '学生' && !at06) {
      const before = await T.js(`document.querySelector('.exercise').innerText`)
      const inputs = await T.js(`document.querySelectorAll('.exercise input[type=text], .exercise textarea, .exercise input:not([type])').length`)
      const svgHasText = await T.js(`document.querySelector('.canvas').textContent.trim().length`)
      await drawScribble(2); await T.click('J’ai terminé')
      const afterLock = await T.js(`document.querySelector('.target')?.textContent`)
      const goodDisabled = !(await T.isEnabled('Good'))
      await clickGrade('again'); await T.waitText('Note enregistrée')
      at06 = { hanzi_visible_avant: before.includes('学') || before.includes('生'), champs_texte: inputs, texte_dans_canvas: svgHasText, reponse_apres_verrouillage: afterLock, good_desactive_sans_criteres: goodDisabled }
      T.record('AT-06', !at06.hanzi_visible_avant && inputs === 0 && svgHasText === 0 && afterLock === '学生' && goodDisabled, at06)
      // AT-07 : entraînement guidé réussi APRÈS l'échec libre
      const wBefore = await stateOf(学生.id, 'writing')
      const pBefore = await hn(`return await db.practiceCount(${JSON.stringify(学生.id)})`)
      await T.click('S’entraîner au tracé'); await T.click('Guidé', { exact: true })
      await T.waitFor(`!!document.querySelector('.trainer .writer svg')`); await T.sleep(800)
      await T.js(`document.querySelector('.trainer .writer').scrollIntoView({block:'center'});true`); await T.sleep(500)
      const box = await T.js(`(()=>{const r=document.querySelector('.trainer .writer svg').getBoundingClientRect();return {l:r.left,t:r.top,s:r.width}})()`)
      const med = JSON.parse(readFileSync(new URL('../../public/strokes/学.json', import.meta.url), 'utf8')).medians
      const sc = (box.s - 24) / 1024, yo = 124 * sc + 12
      for (const m of med) { T.touchStroke(T.densify(m, 30).map(([x, y]) => [box.l + 12 + x * sc, box.t + box.s - yo - y * sc])); await T.sleep(500) }
      await T.waitText('Terminé', 6000).catch(() => {})
      const done = /Terminé (sans|·)/.test(await T.text())
      await T.sleep(500)
      const wAfter = await stateOf(学生.id, 'writing')
      const pAfter = await hn(`return await db.practiceCount(${JSON.stringify(学生.id)})`)
      const last = await hn(`return (await db.eventsFor(${JSON.stringify(学生.id)})).filter(e=>e.skill==='writing').map(e=>e.rating)`)
      at07 = { quiz_guide_termine: done, entrainements: [pBefore, pAfter], etat_writing_inchange: JSON.stringify(wBefore) === JSON.stringify(wAfter), notes_writing: last }
      T.record('AT-07', done && pAfter === pBefore + 1 && at07.etat_writing_inchange && last.join() === 'again', at07)
      await T.click('Suivant', { exact: true })
      continue
    }
    if (target === '中国') {
      await T.click('Voir la réponse')
      const only = !(await T.isEnabled('Good')) && !(await T.isEnabled('Hard')) && (await T.isEnabled('Again'))
      await clickGrade('again'); await T.waitText('Note enregistrée'); await T.click('Suivant', { exact: true })
      const ev = (await hn(`return (await db.eventsFor(${JSON.stringify((await entryBy('中国'))[0].id)})).filter(e=>e.skill==='writing')`))[0]
      T.record('AT-06b', only && ev?.solution_revealed_early === 1 && ev?.rating === 'again', { seul_again_possible: only, solution_revealed_early: ev?.solution_revealed_early })
      continue
    }
    await drawScribble(await T.js(`document.querySelectorAll('.canvas .grid').length`)); await T.click('J’ai terminé')
    await T.check('Tous les caractères'); await T.check('Forme globale'); await clickGrade('good')
    await T.waitText('Note enregistrée'); await T.click('Suivant', { exact: true })
  }
  await T.click('Retour', { exact: true }).catch(() => {})
  const readingAfter = await stateOf(学生.id, 'reading')
  const listen = await stateOf(学生.id, 'listening')
  T.record('AT-08', JSON.stringify(readingBefore) === JSON.stringify(readingAfter) && listen.availability === 'not_introduced' && listen.scheduler_card_json === null,
    { reading_inchange: JSON.stringify(readingBefore) === JSON.stringify(readingAfter), listening: listen.availability })

  // AT-09
  const snap = await hn(`const s=await services.loadSnapshot(); return {q:s.queue.map(i=>i.skill), blocked:s.counts.blockedAudio, audio:[...s.audio.values()]}`)
  await openEntry('学生')
  const badge = await T.js(`document.querySelector('.status-chip')?.textContent`)
  const listeningEvents = await hn(`return (await db.dumpAll()).review_events.filter(e=>e.skill==='listening').length`)
  // D22 (décision utilisateur) : pas de vérification ; l'écoute n'est bloquée que sans voix chinoise.
  T.record('AT-09', snap.blocked === 0 && !badge && listeningEvents === 0, { regle: 'D22 : écoute disponible dès qu’une voix existe', file: snap.q, bloques_audio: snap.blocked, badge: badge ?? null })

  // ---------------- AT-10 : homophones 是 / 事 vérifiés, jusqu'à l'épreuve d'écoute
  await addWord('是'); await addWord('事')
  let at10 = null
  for (let d = 2; d <= 9 && !at10; d++) {
    await setDay(d)
    await runSession(() => 'good', async (skill) => {
      if (skill !== 'listening' || at10) return
      await T.click('Révéler')
      const t = await T.js(`document.querySelector('.exercise').innerText`)
      if (t.includes('Homophones également acceptés')) at10 = { jour: d, texte: t.split('\n').filter((l) => l.includes('Homophones'))[0] }
    }).catch(async (e) => { console.log('session', d, String(e).slice(0, 200)); await T.restart(); await setDay(d) })
  }
  T.record('AT-10', !!at10, at10 ?? 'épreuve d’écoute avec homophones non atteinte')

  // ---------------- AT-12 heatmap
  const todayLocal = await hn(`return (await services.loadSnapshot()).today`)
  await home()
  await T.sleep(800)
  const cell = await T.js(`document.querySelector('.hm[title^="${todayLocal}"]')?.getAttribute('title')`)
  const distinct = await hn(`const e=(await db.dumpAll()).review_events.filter(x=>x.local_date===${JSON.stringify(todayLocal)});return new Set(e.map(x=>x.entry_revision_id+'|'+x.skill)).size`)
  const practices = await hn(`return (await db.dumpAll()).practice_events.length`)
  const againDays = await hn(`const e=(await db.dumpAll()).review_events.filter(x=>x.rating==='again');return [...new Set(e.map(x=>x.local_date))]`)
  T.record('AT-12', cell === `${todayLocal} : ${distinct}`, { case_du_jour: cell, couples_distincts: distinct, entrainements_non_comptes: practices, jours_avec_again: againDays })

  // ---------------- RETRY-01 : réentraînement illimité après « Again », sans effet sur le SRS
  {
    await setDay(dayOffset + 1)
    await home()
    if (await T.isEnabled('Réviser')) {
      await T.click('Réviser'); await T.waitFor(`!!document.querySelector('main.review')`)
      const lbl = await skillOf()
      if (lbl.includes('Écriture')) { await T.click('Voir la réponse') } else { await T.click('Révéler') }
      await clickGrade('again'); await T.waitText('Note enregistrée')
      const before = await hn(`const d=await db.dumpAll();return {ev:d.review_events.length,tr:d.training_events.length,st:JSON.stringify(d.skill_states)}`)
      for (let k = 0; k < 3; k++) {
        await T.click('Révéler'); await T.click(k < 2 ? 'À revoir' : 'Je savais'); await T.sleep(300)
      }
      const after = await hn(`const d=await db.dumpAll();return {ev:d.review_events.length,tr:d.training_events.length,st:JSON.stringify(d.skill_states)}`)
      const caption = await T.js(`document.querySelector('main.review')?.innerText.includes('1 / 3 réussi')`)
      await T.click('Suivant', { exact: true }); await home()
      T.record('RETRY-01', after.ev === before.ev && after.st === before.st && after.tr === before.tr + 3 && caption,
        { exercice: lbl, evenements_srs: [before.ev, after.ev], etats_srs_inchanges: after.st === before.st, entrainements: [before.tr, after.tr], compteur: caption })
    } else T.record('RETRY-01', false, 'aucune révision disponible pour le test')
  }

  // ---------------- AT-15 : séance réelle 10–20 exercices hors réseau (mots supplémentaires)
  await tab('Carnet'); await T.click('', { selector: 'button[aria-label="Importer une liste"]' })
  await T.fill('textarea.import', '你好\n谢谢\n朋友\n喜欢\n吃饭\n今天\n明天\n汉语\n书\n水\n茶\n家\n')
  await T.click('Analyser'); await T.waitText('Aperçu (12 lignes)'); await T.click('Enregistrer 12'); await T.sleep(800)
  let best = { count: 0, skills: [] }, bestDay = null
  for (let d = 10; d <= 24 && best.count < 10; d++) {
    await setDay(d)
    const q = await hn(`return (await services.loadSnapshot()).queue.length`)
    if (q >= 10 || d === 24) {
      const t0 = Date.now()
      const s = await runSession(() => (Math.random() < 0.2 ? 'again' : 'good'))
      if (s.count > best.count) { best = { ...s, seconds: Math.round((Date.now() - t0) / 1000) }; bestDay = d }
    } else await runSession(() => 'good')
  }
  const integ = await hn(`return await db.integrityCheck()`)
  T.record('AT-15', best.count >= 10 && new Set(best.skills).size === 3 && integ.mismatches.length === 0 && T.sh('settings get global airplane_mode_on') === '1',
    { exercices: best.count, competences: [...new Set(best.skills)], duree_s: best.seconds, jour: bestDay, coherence: integ, mode_avion: T.sh('settings get global airplane_mode_on') })

  // ---------------- D24 : import JSON avec thème et champs partiels
  await tab('Carnet'); await T.click('', { selector: 'button[aria-label="Importer une liste"]' })
  await T.fill('textarea.import', JSON.stringify({ format: 'hanzinote-words', version: 1, theme: 'Famille', words: [{ hanzi: '爸爸' }, { pinyin: 'māma' }, { translation: 'grand frère' }, { hanzi: '家', translation: 'famille' }] }))
  await T.click('Analyser'); await T.waitText('Aperçu (4 lignes)', 15000)
  await T.click('Enregistrer'); await T.sleep(1200)
  const fam = await hn(`return (await db.listEntries()).filter(e=>e.theme==='Famille').map(e=>e.simplified+'|'+e.pinyin_canonical+'|'+e.meaning_fr)`)
  T.record('JSON-01', fam.length === 4 && fam.some((x) => x.startsWith('妈妈|')) && fam.some((x) => x.startsWith('家|') && x.endsWith('|famille')), { importes: fam })

  // ---------------- AT-13 : export / restauration sur installation vierge / JSON invalide
  await tab('Aujourd’hui'); await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.click('Exporter le carnet'); await T.sleep(2500)
  sysTap('SAVE'); await T.waitText('Sauvegarde écrite', 10000)
  const fpExport = (await T.text()).match(/empreinte ([0-9a-f]{16})/)?.[1]
  const fname = `hanzinote-${new Date().toISOString().slice(0, 10)}.json`
  await T.freshInstall()
  await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.click('Restaurer…'); await T.sleep(2500)
  sysTap(fname); await T.waitText('Restaurer', 8000)
  await T.click('Restaurer', { exact: true }); await T.waitText('Restauration réussie', 15000)
  const fpRestore = (await T.text()).match(/Restauration réussie \(empreinte ([0-9a-f]{16})/)?.[1]
  const integ2 = await hn(`return await db.integrityCheck()`)
  // fichier invalide
  T.sh(`head -c 3000 /sdcard/Download/${fname} > /sdcard/Download/zz-invalide.json`)
  T.sh('content call --uri content://media/external/file --method scan_volume --arg external_primary')
  const before = await hn(`return (await db.dumpAll()).review_events.length`)
  await T.click('Restaurer…'); await T.sleep(2500); sysTap('zz-invalide.json')
  await T.waitText('Fichier refusé', 8000)
  const afterInvalid = await hn(`return (await db.dumpAll()).review_events.length`)
  T.record('AT-13', fpExport && fpExport === fpRestore && integ2.mismatches.length === 0 && before === afterInvalid,
    { empreinte_export: fpExport, empreinte_restauree: fpRestore, coherence: integ2.checked, invalide_rejete_sans_perte: before === afterInvalid })

  // ---------------- AT-14 : rappels
  const permBefore = T.sh(`dumpsys package ${T.PKG} | grep 'POST_NOTIFICATIONS: granted' | head -1`).trim()
  const requested = T.sh(`dumpsys package ${T.PKG} | sed -n '/requested permissions/,/install permissions/p'`)
  await T.js('history.back();true'); await T.sleep(300)
  await T.restart()
  await T.click('', { selector: 'button[aria-label="Paramètres"]' })
  await T.check('Me rappeler'); await T.sleep(2500)
  if (!sysTap("Don’t allow")) { if (!sysTap("Don't allow")) sysTap('DON’T ALLOW') }
  await T.waitText('Permission refusée', 8000).catch(() => {})
  const refused = (await T.text()).includes('Permission refusée')
  const toggleOff = await T.js(`[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Me rappeler')).querySelector('input').checked===false`)
  await T.js('history.back();true'); await T.sleep(400)
  const usable = /Réviser|à faire|à jour/.test(await T.text())
  T.sh(`pm grant ${T.PKG} android.permission.POST_NOTIFICATIONS`)
  await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.check('Me rappeler'); await T.sleep(2500)
  // Jour simulé où des révisions sont dues → replanification
  await setDay(30)
  const planned = await hn(`const r=await services.refreshReminder();return r.scheduledAt?r.scheduledAt.toISOString():r.reason`)
  await T.js('history.back();true'); await T.sleep(300); await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.sleep(800)
  const info = await T.js(`[...document.querySelectorAll('section')].find(c=>c.textContent.includes('Rappel quotidien')).innerText`)
  const alarms = T.sh(`dumpsys alarm | grep -A3 'com.jonathan.hanzinote' | head -12`)
  T.record('AT-14', refused && toggleOff && usable && !requested.includes('SCHEDULE_EXACT_ALARM') && !Number.isNaN(Date.parse(planned)) && alarms.includes('com.jonathan.hanzinote'),
    { permission_avant_optin: permBefore, refus: refused, interrupteur_reste_off: toggleOff, app_utilisable: usable, exact_alarm_demandee: requested.includes('SCHEDULE_EXACT_ALARM'), planifie: planned, ecran: info.split('\n').slice(-1)[0], alarme_systeme: alarms.split('\n').filter(Boolean).slice(0, 6) })

  mkdirSync('docs/acceptance', { recursive: true })
  writeFileSync('docs/acceptance/results.json', JSON.stringify({ at: new Date().toISOString(), device, voice, results: T.allResults() }, null, 2) + '\n')
  console.log('\nrésumé :', T.allResults().map((r) => `${r.id}:${r.ok ? 'PASS' : 'FAIL'}`).join(' '))
  T.disconnect(); process.exit(0)
}

function sysTap(textValue) {
  const xml = T.sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml')
  for (const m of xml.matchAll(/<node [^>]*>/g)) {
    const n = m[0]
    const t = n.match(/ text="([^"]*)"/)?.[1]
    if (t !== textValue) continue
    const b = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number)
    T.adb('shell', 'input', 'tap', String((b[0] + b[2]) >> 1), String((b[1] + b[3]) >> 1))
    return true
  }
  return false
}

main().catch((e) => { console.error(e); try { writeFileSync('docs/acceptance/results.partial.json', JSON.stringify(T.allResults(), null, 2)) } catch { /* */ } process.exit(1) })
