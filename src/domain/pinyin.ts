/**
 * Pinyin (FR-DICT-03). Représentation canonique = pinyin numéroté de la source
 * (« xue2 sheng5 », ton neutre = 5), espaces entre syllabes conservés.
 * Affichage = diacritiques. Normalisation Unicode conservatrice (NFC uniquement).
 */
const TONE_MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'], e: ['ē', 'é', 'ě', 'è'], i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'], u: ['ū', 'ú', 'ǔ', 'ù'], ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
}

/** Une syllabe numérotée → diacritique (règle standard a/e > ou > dernière voyelle). */
export function syllableToMarked(syl: string): string {
  const m = syl.match(/^([a-züv:]+?)([1-5])$/i)
  if (!m) return syl.replace(/u:|v/g, 'ü')
  let base = m[1]!.replace(/u:|v/g, 'ü').replace(/U:|V/g, 'Ü')
  const tone = Number(m[2])
  if (tone === 5) return base
  const lower = base.toLowerCase()
  let idx = lower.search(/[ae]/)
  if (idx < 0) idx = lower.indexOf('ou')
  if (idx < 0) {
    for (let i = lower.length - 1; i >= 0; i--) if ('aeiouü'.includes(lower[i]!)) { idx = i; break }
  }
  if (idx < 0) return base
  const ch = lower[idx]!
  let marked = TONE_MARKS[ch]![tone - 1]!
  if (base[idx] !== ch) marked = marked.toUpperCase()
  base = base.slice(0, idx) + marked + base.slice(idx + 1)
  return base
}

/** « xue2 sheng5 » → « xuéshēng » (concaténé) ; les syllabes non pinyin sont gardées telles quelles. */
export function toMarked(numbered: string, joiner = ''): string {
  return numbered.trim().split(/\s+/).filter(Boolean).map(syllableToMarked).join(joiner)
}

const MARK_TO_PLAIN: Record<string, [string, number]> = {}
for (const [v, marks] of Object.entries(TONE_MARKS)) marks.forEach((mk, i) => { MARK_TO_PLAIN[mk] = [v, i + 1]; MARK_TO_PLAIN[mk.toUpperCase()] = [v.toUpperCase(), i + 1] })

/** Saisie utilisateur (diacritiques, numéros ou mélange) → forme numérotée syllabe par syllabe si possible. */
export function normalizeUserPinyin(input: string): string {
  const s = input.normalize('NFC').trim().replace(/\s+/g, ' ')
  if (!s) return ''
  return s.split(' ').map((syl) => {
    if (/[1-5]$/.test(syl)) return syl.replace(/v/g, 'u:').replace(/ü/g, 'u:')
    let tone = 5, out = ''
    for (const c of syl) {
      const hit = MARK_TO_PLAIN[c]
      if (hit) { out += hit[0]; tone = hit[1] } else out += c
    }
    return (out.replace(/ü/g, 'u:') + tone)
  }).join(' ')
}

/** Clé de recherche : minuscules, sans tons, sans espaces (« xuesheng »). */
export function searchKey(pinyin: string): string {
  let out = ''
  for (const c of pinyin.normalize('NFC').toLowerCase()) {
    const hit = MARK_TO_PLAIN[c]
    out += hit ? hit[0] : c
  }
  return out.replace(/u:|v/g, 'ü').replace(/[1-5\s'·-]/g, '')
}

/** Clé tonale (homophones stricts) : « xue2sheng5 », ü normalisé. */
export function toneKey(numbered: string): string {
  return numbered.toLowerCase().replace(/u:|v/g, 'ü').replace(/\s+/g, '')
}
