// Copie un sous-ensemble de hanzi-writer-data (Arphic PL) dans src/assets/strokes
// + licence + manifest (version, sha256 par fichier). Usage : node scripts/build-stroke-subset.mjs
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const pkgDir = dirname(require.resolve('hanzi-writer-data/package.json'))
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
// M0 : 学生 + jeu AT-04 + mots de test FR-WRITE-03.
const CHARS = [...new Set([...'学生一十口人永我谢中国老师'])]
const out = 'src/assets/strokes'
mkdirSync(out, { recursive: true })
const files = {}
for (const ch of CHARS) {
  const src = join(pkgDir, `${ch}.json`)
  const buf = readFileSync(src)
  writeFileSync(join(out, `${ch}.json`), buf)
  files[ch] = createHash('sha256').update(buf).digest('hex')
}
copyFileSync(join(pkgDir, 'ARPHICPL.TXT'), join(out, 'ARPHICPL.TXT'))
writeFileSync(join(out, 'manifest.json'), JSON.stringify({
  source: 'hanzi-writer-data', version: pkg.version, license: 'Arphic Public License (ARPHICPL.TXT)',
  modification: 'Fichiers copiés sans modification ; sous-ensemble de caractères.', files,
}, null, 2) + '\n')
console.log(`copié ${CHARS.length} caractères depuis hanzi-writer-data@${pkg.version}`)
