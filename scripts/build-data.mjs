// Builds the embedded data assets (runs at build time, offline):
//  - public/dict/{cfdict,cedict}/NN.json : preprocessed dictionaries split into 64 shards
//  - public/strokes/<char>.json           : hanzi-writer-data stroke data (all characters)
//  - src/assets/data-manifest.json        : provenance, versions, hashes
// Shards are ADAPTATIONS (format only, content unchanged) redistributed under
// their source license: CFDICT CC BY-SA 3.0, CC-CEDICT CC BY-SA 4.0.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const SHARDS = 64
const sha = (b) => createHash('sha256').update(b).digest('hex')
export const shardOf = (word) => word.codePointAt(0) % SHARDS

const ALL_ROWS = []
function parseU8(text, sourceId) {
  const shards = Array.from({ length: SHARDS }, () => ({}))
  let n = 0
  text.split('\n').forEach((line, i) => {
    if (line.startsWith('#') || !line.trim()) return
    const m = line.match(/^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/)
    if (!m) return
    const [, trad, simp, pinyin, gloss] = m
    ;(shards[shardOf(simp)][simp] ??= []).push([trad, pinyin, gloss.split('/').filter(Boolean).join(' ; '), `${sourceId}:L${i + 1}`])
    ALL_ROWS.push({ sourceId, simp, pinyin, segs: gloss.split('/').filter(Boolean) })
    n++
  })
  return { shards, n }
}

function writeShards(dir, shards) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  shards.forEach((s, i) => writeFileSync(join(dir, `${String(i).padStart(2, '0')}.json`), JSON.stringify(s)))
}

const manifest = { built_at_utc: new Date().toISOString(), dictionaries: {}, strokes: {} }

// --- CFDICT
const cfPath = 'data/sources/cfdict_2024-12-14.u8'
const cfBuf = readFileSync(cfPath)
const cf = parseU8(cfBuf.toString('utf8'), 'cfdict')
writeShards('public/dict/cfdict', cf.shards)
manifest.dictionaries.cfdict = { source_id: 'cfdict', source_release: '2024-12-14', file: cfPath, sha256: sha(cfBuf), entries: cf.n, license: 'CC BY-SA 3.0', url: 'https://chine.in/mandarin/dictionnaire/CFDICT/', lang: 'fr', modification: 'Reformatted into JSON shards (key = simplified); glosses unchanged, "/" replaced with ";".' }

// --- CC-CEDICT
const zip = 'data/sources/cedict_1_0_ts_utf-8_mdbg_2026-11-14.zip'
const ceBuf = execFileSync('unzip', ['-p', zip, 'cedict_ts.u8'], { maxBuffer: 64 * 1024 * 1024 })
const ce = parseU8(ceBuf.toString('utf8'), 'cedict')
writeShards('public/dict/cedict', ce.shards)
manifest.dictionaries.cedict = { source_id: 'cedict', source_release: '2026-11-14T02:25:17Z', file: zip, sha256: sha(readFileSync(zip)), entries: ce.n, license: 'CC BY-SA 4.0', url: 'https://www.mdbg.net/chinese/dictionary?page=cc-cedict', lang: 'en', modification: 'Reformatted into JSON shards (key = simplified); glosses unchanged, "/" replaced with ";".' }

// --- Reverse indexes (JSON import: pinyin only or translation only → characters)
// Keys must match domain/pinyin.searchKey and dictionary.meaningKey.
const pyKey = (p) => p.toLowerCase().replace(/u:|v/g, 'ü').replace(/[1-5\s'·-]/g, '')
const frKey = (s) => // same normalization for French and English glosses
   s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[«»"!?.]/g, '').replace(/\s+/g, ' ').trim()
const FR_ARTICLES = /^(le |la |les |l'|un |une |des |se |s'|etre |faire )/
const EN_ARTICLES = /^(to |a |an |the )/
const variants = (k, articles) => [k, k.replace(articles, '')].filter((x, i, a) => x.length >= 2 && x.length <= 40 && a.indexOf(x) === i)
const bucket = (k) => (/^[a-z]/.test(k) ? k[0] : '_')
function writeIndex(dir, map) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  const shards = {}
  for (const [k, v] of map) (shards[bucket(k)] ??= {})[k] = v
  for (const [b, o] of Object.entries(shards)) writeFileSync(join(dir, `${b}.json`), JSON.stringify(o))
}
// Candidates per key, best first: primary sense, word present in both dictionaries, unqualified sense, then most productive word.
const RARE = /\((literary|archaic|old|dialect|classical|Cantonese|Taiwan|obsolete|onom\.)[^)]*\)/i
const inBoth = new Set(ALL_ROWS.filter((r) => r.sourceId === 'cfdict').map((r) => r.simp))
// Commonness proxy (no frequency data): number of distinct headwords containing the word.
const productivity = new Map()
for (const w of new Set(ALL_ROWS.map((r) => r.simp))) {
  const chars = [...w], subs = new Set()
  for (let i = 0; i < chars.length; i++) for (let j = i + 1; j <= Math.min(chars.length, i + 4); j++) subs.add(chars.slice(i, j).join(''))
  for (const x of subs) productivity.set(x, (productivity.get(x) ?? 0) + 1)
}
const py = new Map(), fr = new Map(), enIdx = new Map()
const add = (m, k, simp, pinyin, score = 0) => { const l = m.get(k) ?? m.set(k, []).get(k); l.push({ simp, pinyin, score }) }
for (const r of ALL_ROWS) {
  add(py, pyKey(r.pinyin), r.simp, r.pinyin, inBoth.has(r.simp) ? 0 : 1)
  const target = r.sourceId === 'cfdict' ? fr : enIdx
  r.segs.forEach((seg, pos) => {
    if (r.sourceId === 'cedict' && /^(CL:|variant of|see |old variant|surname )/.test(seg)) return
    const score = Math.min(pos, 9) * 10 + (RARE.test(seg) ? 4 : 0) + (inBoth.has(r.simp) ? 0 : 2)
    for (const k of variants(frKey(seg), r.sourceId === 'cfdict' ? FR_ARTICLES : EN_ARTICLES)) add(target, k, r.simp, r.pinyin, score)
  })
}
const finalize = (m) => {
  for (const [k, l] of m) {
    const seen = new Set()
    m.set(k, l.sort((a, b) => a.score - b.score || (productivity.get(b.simp) ?? 0) - (productivity.get(a.simp) ?? 0)).filter((x) => !seen.has(`${x.simp}|${x.pinyin}`) && seen.add(`${x.simp}|${x.pinyin}`)).slice(0, 40).map((x) => [x.simp, x.pinyin]))
  }
}
finalize(py); finalize(fr); finalize(enIdx)
writeIndex('public/dict/by-pinyin', py)
writeIndex('public/dict/by-fr', fr)
writeIndex('public/dict/by-en', enIdx)

// --- Traits
const require = createRequire(import.meta.url)
const hwd = dirname(require.resolve('hanzi-writer-data/package.json'))
const hwdVersion = JSON.parse(readFileSync(join(hwd, 'package.json'), 'utf8')).version
rmSync('public/strokes', { recursive: true, force: true }); mkdirSync('public/strokes', { recursive: true })
const h = createHash('sha256'); const chars = []
for (const f of readdirSync(hwd).filter((f) => f.endsWith('.json') && f !== 'package.json').sort()) {
  const buf = readFileSync(join(hwd, f)); h.update(f).update(buf)
  writeFileSync(join('public/strokes', f), buf); chars.push(f.slice(0, -5))
}
copyFileSync(join(hwd, 'ARPHICPL.TXT'), 'public/strokes/ARPHICPL.TXT')
manifest.strokes = { source: 'hanzi-writer-data', version: hwdVersion, characters: chars.length, sha256_all: h.digest('hex'), license: 'Arphic Public License', modification: 'Files copied unmodified.' }
writeFileSync('public/strokes/index.json', JSON.stringify(chars.join('')))

// --- Licences npm de production (depuis package-lock, hors ligne)
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
manifest.npm = Object.entries(lock.packages)
  .filter(([path, p]) => path.startsWith('node_modules/') && !p.dev && !p.devOptional && !p.optional)
  .map(([path, p]) => ({ name: path.split('node_modules/').at(-1), version: p.version, license: p.license ?? 'see package' }))
  .sort((a, b) => a.name.localeCompare(b.name))

mkdirSync('src/assets', { recursive: true })
writeFileSync('src/assets/data-manifest.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(`cfdict ${cf.n} · cedict ${ce.n} · traits ${chars.length}`)
