// Bibliothèque e2e : pilote l'app HanziNote dans l'émulateur/appareil adb via DevTools
// (lecture DOM, clics) et adb (vrais événements tactiles, kill, permissions, mode avion).
import { execFileSync } from 'node:child_process'

export const PKG = 'com.jonathan.hanzinote'
export const adb = (...a) => execFileSync('adb', a, { maxBuffer: 32 * 1024 * 1024 }).toString().trim()
export const sh = (cmd) => adb('shell', cmd)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let evalFn = null
let wsRef = null

export async function connect(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      const pid = adb('shell', 'pidof', PKG)
      adb('forward', 'tcp:9334', `localabstract:webview_devtools_remote_${pid}`)
      const pages = await (await fetch('http://127.0.0.1:9334/json')).json()
      const page = pages.find((p) => p.type === 'page')
      if (!page) throw new Error('pas de page')
      const ws = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
      let id = 0
      const pending = new Map()
      ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id) })
      wsRef = ws
      evalFn = async (expression) => {
        const myId = ++id
        const p = new Promise((r) => pending.set(myId, r))
        ws.send(JSON.stringify({ id: myId, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
        const d = await p
        if (d.result?.exceptionDetails) throw new Error(`JS: ${d.result.exceptionDetails.exception?.description ?? JSON.stringify(d.result.exceptionDetails)}`.slice(0, 600))
        return d.result?.result?.value
      }
      await waitFor('document.readyState === "complete" && !!document.querySelector(".app")', 15000)
      return
    } catch { await sleep(700) }
  }
  throw new Error('connexion DevTools impossible')
}
export const disconnect = () => { try { wsRef?.close() } catch { /* */ } }
export const js = (expr) => evalFn(expr)

export async function waitFor(expr, timeout = 8000) {
  const t0 = Date.now()
  for (;;) {
    try { const v = await evalFn(`(()=>{try{return ${expr}}catch(e){return false}})()`); if (v) return v } catch { /* reconnect in progress */ }
    if (Date.now() - t0 > timeout) throw new Error(`timeout: ${expr}`)
    await sleep(150)
  }
}

export const text = () => js('document.body.innerText')
export async function waitText(s, timeout = 8000) { return waitFor(`document.body.innerText.includes(${JSON.stringify(s)})`, timeout) }

/** Clique le premier bouton (ou label) dont le texte commence par `label`. */
export async function click(label, { exact = false, selector = 'button', timeout = 6000 } = {}) {
  const expr = `(()=>{const els=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(b=>!b.disabled&&b.getClientRects().length>0);const t=${JSON.stringify(label)};const b=els.find(b=>${exact ? 'b.textContent.trim()===t' : 'b.textContent.trim().startsWith(t)'});if(!b)return false;b.scrollIntoView({block:'center'});b.click();return true})()`
  await waitFor(expr, timeout)
  await sleep(250)
}
export async function isEnabled(label) {
  return js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(label)}));return b?!b.disabled:null})()`)
}

/** Remplit un input/textarea React (setter natif + événement input). */
export async function fill(selector, value, index = 0) {
  await waitFor(`document.querySelectorAll(${JSON.stringify(selector)}).length > ${index}`)
  await js(`(()=>{const el=document.querySelectorAll(${JSON.stringify(selector)})[${index}];const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));return true})()`)
  await sleep(200)
}

/** Coche une case dont le libellé commence par `label`. */
export async function check(label, on = true) {
  await waitFor(`(()=>{const l=[...document.querySelectorAll('label')].find(l=>l.textContent.trim().startsWith(${JSON.stringify(label)}));if(!l)return false;const i=l.querySelector('input');if(i.checked!==${on})i.click();return true})()`)
  await sleep(150)
}

export function forceStop() { adb('shell', 'am', 'force-stop', PKG) }
export async function launch() { adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`); await sleep(1500); await connect() }
export async function restart() { disconnect(); forceStop(); await sleep(800); await launch() }
export async function freshInstall() { disconnect(); adb('shell', 'pm', 'clear', PKG); await sleep(500); await launch() }
export const airplane = (on) => sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`)

// ---------------------------------------------------------- tracés tactiles réels
let cal = null
/** Calibre device px ↔ CSS px via une couche plein écran temporaire (aucun bouton touché). */
export async function calibrate() {
  await js(`(()=>{const o=document.createElement('div');o.id='__calib';o.style.cssText='position:fixed;inset:0;z-index:99999;background:transparent;touch-action:none';document.body.appendChild(o);return true})()`)
  const dpr = await js('devicePixelRatio'), vh = await js('innerHeight'), vw = await js('innerWidth')
  const pts = [[vw * 0.25, vh * 0.35], [vw * 0.75, vh * 0.65]].map(([x, y]) => [Math.round(x * dpr), Math.round(y * dpr)])
  const seen = []
  for (const [x, y] of pts) {
    await js(`window.__cal=null;document.getElementById('__calib').addEventListener('pointerdown',e=>{window.__cal={x:e.clientX,y:e.clientY}},{once:true});true`)
    adb('shell', 'input', 'tap', String(x), String(y)); await sleep(500)
    const c = await js('window.__cal'); if (!c) throw new Error('calibration : tap non reçu')
    seen.push(c)
  }
  await js(`document.getElementById('__calib').remove();true`)
  const k = (pts[1][0] - pts[0][0]) / (seen[1].x - seen[0].x)
  cal = { k, ox: pts[0][0] - seen[0].x * k, oy: pts[0][1] - seen[0].y * k }
  return cal
}
/** Trace un trait (points en px CSS du viewport) par événements tactiles réels. */
export function touchStroke(cssPoints) {
  const dev = cssPoints.map(([x, y]) => [Math.round(cal.ox + x * cal.k), Math.round(cal.oy + y * cal.k)])
  const cmds = [`input motionevent DOWN ${dev[0][0]} ${dev[0][1]}`, ...dev.slice(1).map(([x, y]) => `input motionevent MOVE ${x} ${y}`), `input motionevent UP ${dev.at(-1)[0]} ${dev.at(-1)[1]}`]
  adb('shell', cmds.join(';'))
}
export function densify(pts, step = 30) {
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
  }
  out.push(pts.at(-1))
  return out
}

// ---------------------------------------------------------- rapport
const results = []
export function record(id, ok, detail) {
  results.push({ id, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id} — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`)
}
export const allResults = () => results
