// Captures d'écran des écrans principaux, thème clair puis sombre (app e2e avec données).
// Usage : node scripts/e2e/screenshots.mjs <dossier>
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import * as T from './lib.mjs'

const out = process.argv[2] ?? 'docs/screenshots/m3'
mkdirSync(out, { recursive: true })
const shot = (n) => writeFileSync(`${out}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }))

async function tab(name) {
  for (let i = 0; i < 12; i++) {
    if (await T.js(`!!document.querySelector('.navbar')`)) { await T.click(name, { exact: true }); return }
    if (await T.js(`!!document.querySelector('main.review')`)) { await T.click('', { selector: 'button[aria-label="Quitter la séance"]' }); await T.sleep(400); if ((await T.text()).includes('Quitter sans noter')) await T.click('Quitter sans noter'); continue }
    await T.js('history.back();true'); await T.sleep(350)
  }
}
const top = () => T.js('window.scrollTo(0,0);true')

async function series(theme) {
  await tab('Aujourd’hui'); await top(); await T.sleep(900); shot(`${theme}-1-aujourdhui`)
  await T.js('window.scrollTo(0, 700);true'); await T.sleep(600); shot(`${theme}-1b-tableau-de-bord`); await top()
  await T.click('S’entraîner librement'); await T.sleep(800); shot(`${theme}-9-entrainement-choix`)
  await T.click('Commencer'); await T.sleep(900); shot(`${theme}-9b-entrainement`)
  await T.click('Révéler'); await T.sleep(500); shot(`${theme}-9c-entrainement-revele`)
  await T.click('', { selector: 'button[aria-label="Terminer l’entraînement"]' }); await T.sleep(400)
  await tab('Carnet'); await top(); await T.sleep(700); shot(`${theme}-2-carnet`)
  const word = await T.js(`[...document.querySelectorAll('.entries li .hz')].map(e=>e.textContent).find(t=>t==='银行') ?? document.querySelector('.entries li .hz')?.textContent`)
  await T.js(`[...document.querySelectorAll('.entries li')].find(li=>li.querySelector('.hz').textContent===${JSON.stringify(word)}).querySelector('button').click();true`)
  await T.sleep(1200); shot(`${theme}-3-fiche`)
  await T.js('window.scrollTo(0, 900);true'); await T.sleep(1500); shot(`${theme}-4-fiche-trace`)
  await tab('Aujourd’hui')
  if (await T.isEnabled('Réviser')) {
    await T.click('Réviser'); await T.sleep(900); shot(`${theme}-5-revision`)
    for (let i = 0; i < 25; i++) {
      const l = await T.js(`document.querySelector('.topbar h1')?.textContent ?? ''`)
      if (!l) break
      if (l.includes('Écriture')) {
        shot(`${theme}-6-ecriture`)
        await T.click('Voir la réponse'); await T.sleep(700); await top(); shot(`${theme}-7-ecriture-revelee`)
        break
      }
      await T.click('Révéler'); await T.sleep(300); if (i === 0) shot(`${theme}-5b-lecture-revelee`)
      await T.click('Again'); await T.sleep(500)
    }
  }
  await tab('Aujourd’hui')
  await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.sleep(900); shot(`${theme}-8-parametres`)
}

await T.connect()
await T.js(`window.__hn.clock.setClockOffsetForE2E(40*86400000);document.dispatchEvent(new Event('visibilitychange'));true`)
await tab('Aujourd’hui'); await T.click('', { selector: 'button[aria-label="Paramètres"]' }); await T.click('Clair'); await T.sleep(500)
await series('clair')
await T.click('Sombre'); await T.sleep(500)
await series('sombre')
await T.click('Système'); await T.sleep(300)
T.disconnect(); process.exit(0)
