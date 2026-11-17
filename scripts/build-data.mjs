// Construit les assets de données embarqués (exécuté au build, hors ligne) :
//  - public/dict/{cfdict,cedict}/NN.json : dictionnaires prétraités, découpés en 64 fragments
//  - public/strokes/<car>.json            : données de traits hanzi-writer-data (toutes)
//  - src/assets/data-manifest.json        : provenance, versions, hashes
// Les fragments sont des ADAPTATIONS (format seulement, contenu non modifié) redistribuées
// sous la licence de leur source : CFDICT CC BY-SA 3.0, CC-CEDICT CC BY-SA 4.0.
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
manifest.dictionaries.cfdict = { source_id: 'cfdict', source_release: '2024-12-14', file: cfPath, sha256: sha(cfBuf), entries: cf.n, license: 'CC BY-SA 3.0', url: 'https://chine.in/mandarin/dictionnaire/CFDICT/', lang: 'fr', modification: 'Reformatage en fragments JSON (clé = simplifié) ; gloses inchangées, « / » remplacé par « ; ».' }

// --- CC-CEDICT
const zip = 'data/sources/cedict_1_0_ts_utf-8_mdbg_2026-11-14.zip'
const ceBuf = execFileSync('unzip', ['-p', zip, 'cedict_ts.u8'], { maxBuffer: 64 * 1024 * 1024 })
const ce = parseU8(ceBuf.toString('utf8'), 'cedict')
writeShards('public/dict/cedict', ce.shards)
manifest.dictionaries.cedict = { source_id: 'cedict', source_release: '2026-11-14T02:25:17Z', file: zip, sha256: sha(readFileSync(zip)), entries: ce.n, license: 'CC BY-SA 4.0', url: 'https://www.mdbg.net/chinese/dictionary?page=cc-cedict', lang: 'en', modification: 'Reformatage en fragments JSON (clé = simplifié) ; gloses inchangées, « / » remplacé par « ; ».' }

// --- Index inverses (import JSON : pinyin seul ou traduction seule → caractères)
// Clés identiques à domain/pinyin.searchKey et à dictionary.frKey.
const pyKey = (p) => p.toLowerCase().replace(/u:|v/g, 'ü').replace(/[1-5\s'·-]/g, '')
const frKey = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[«»"!?.]/g, '').replace(/\s+/g, ' ').trim()
const frVariants = (k) => [k, k.replace(/^(le |la |les |l'|un |une |des |se |s'|etre |faire )/, '')].filter((x, i, a) => x.length >= 2 && x.length <= 40 && a.indexOf(x) === i)
const bucket = (k) => (/^[a-z]/.test(k) ? k[0] : '_')
function writeIndex(dir, map) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  const shards = {}
  for (const [k, v] of map) (shards[bucket(k)] ??= {})[k] = v
  for (const [b, o] of Object.entries(shards)) writeFileSync(join(dir, `${b}.json`), JSON.stringify(o))
}
const py = new Map(), fr = new Map()
const add = (m, k, simp, pinyin) => { const l = m.get(k) ?? m.set(k, []).get(k); if (!l.some((x) => x[0] === simp && x[1] === pinyin) && l.length < 40) l.push([simp, pinyin]) }
for (const r of ALL_ROWS) {
  add(py, pyKey(r.pinyin), r.simp, r.pinyin)
  if (r.sourceId === 'cfdict') for (const seg of r.segs) for (const k of frVariants(frKey(seg))) add(fr, k, r.simp, r.pinyin)
}
writeIndex('public/dict/by-pinyin', py)
writeIndex('public/dict/by-fr', fr)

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
manifest.strokes = { source: 'hanzi-writer-data', version: hwdVersion, characters: chars.length, sha256_all: h.digest('hex'), license: 'Arphic Public License', modification: 'Fichiers copiés sans modification.' }
writeFileSync('public/strokes/index.json', JSON.stringify(chars.join('')))

// --- Licences npm de production (depuis package-lock, hors ligne)
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
manifest.npm = Object.entries(lock.packages)
  .filter(([path, p]) => path.startsWith('node_modules/') && !p.dev && !p.devOptional && !p.optional)
  .map(([path, p]) => ({ name: path.split('node_modules/').at(-1), version: p.version, license: p.license ?? 'voir paquet' }))
  .sort((a, b) => a.name.localeCompare(b.name))

mkdirSync('src/assets', { recursive: true })
writeFileSync('src/assets/data-manifest.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(`cfdict ${cf.n} · cedict ${ce.n} · traits ${chars.length}`)
