/**
 * Pinyin (FR-DICT-03). Canonical form = the source's numbered pinyin
 * ("xue2 sheng5", neutral tone = 5), spaces between syllables kept.
 * Display = tone marks. Conservative Unicode normalization (NFC only).
 */
const TONE_MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'], e: ['ē', 'é', 'ě', 'è'], i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'], u: ['ū', 'ú', 'ǔ', 'ù'], ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
}

/** One numbered syllable → tone mark (standard rule a/e > ou > last vowel). */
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

/** "xue2 sheng5" → "xuéshēng" (joined); non-pinyin syllables are kept as is. */
export function toMarked(numbered: string, joiner = ''): string {
  return numbered.trim().split(/\s+/).filter(Boolean).map(syllableToMarked).join(joiner)
}

const MARK_TO_PLAIN: Record<string, [string, number]> = {}
for (const [v, marks] of Object.entries(TONE_MARKS)) marks.forEach((mk, i) => { MARK_TO_PLAIN[mk] = [v, i + 1]; MARK_TO_PLAIN[mk.toUpperCase()] = [v.toUpperCase(), i + 1] })

// Pinyin syllable shape: optional initial + final (permissive superset of valid syllables).
const SYLLABLE = /^(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(?:iang|iong|uang|ang|eng|ing|ong|ian|iao|uai|uan|üan|ai|an|ao|ei|en|er|ia|ie|in|iu|ou|ua|ue|üe|ui|un|ün|uo|a|e|i|o|u|ü)$/
const MAX_SYLLABLE = 6

/** Splits an unspaced word into syllables ("tiānqì" → ["tiān", "qì"]); null if impossible. */
function segment(word: string): string[] | null {
  const chars = [...word]
  const plain = chars.map((c) => (MARK_TO_PLAIN[c]?.[0] ?? c).toLowerCase().replace('v', 'ü'))
  const marked: number[] = chars.map((c) => (MARK_TO_PLAIN[c] ? 1 : 0))
  const n = chars.length
  // cost = [syllables starting with a vowel after the first, syllable count]; lower is better
  const best: ([number, number, number] | null)[] = Array(n + 1).fill(null)
  best[0] = [0, 0, -1]
  for (let i = 0; i < n; i++) {
    const from = best[i]
    if (!from) continue
    for (let j = i + 1; j <= Math.min(n, i + MAX_SYLLABLE); j++) {
      if (!SYLLABLE.test(plain.slice(i, j).join(''))) continue
      if (marked.slice(i, j).reduce((a, b) => a + b, 0) > 1) continue
      const cost: [number, number, number] = [from[0] + (i > 0 && /[aeo]/.test(plain[i]!) ? 1 : 0), from[1] + 1, i]
      const cur = best[j]
      if (!cur || cost[0] < cur[0] || (cost[0] === cur[0] && cost[1] < cur[1])) best[j] = cost
    }
  }
  if (!best[n]) return null
  const out: string[] = []
  for (let j = n; j > 0; j = best[j]![2]) out.unshift(chars.slice(best[j]![2], j).join(''))
  return out
}

function markedSyllableToNumbered(syl: string): string {
  let tone = 5, out = ''
  for (const c of syl) {
    const hit = MARK_TO_PLAIN[c]
    if (hit) { out += hit[0]; tone = hit[1] } else out += c
  }
  return out.replace(/ü/g, 'u:') + tone
}

/** User input (tone marks, numbers or mixed) → numbered form, one syllable per space-separated item. */
export function normalizeUserPinyin(input: string): string {
  const s = input.normalize('NFC').trim().replace(/['’·-]/g, ' ').replace(/\s+/g, ' ')
  if (!s) return ''
  return s.split(' ').flatMap((word) => {
    const numbered = word.match(/[^1-5]+[1-5]/g)
    if (numbered && numbered.join('') === word) return numbered.map((syl) => syl.replace(/v/g, 'u:').replace(/ü/g, 'u:'))
    return (segment(word) ?? [word]).map(markedSyllableToNumbered)
  }).join(' ')
}

/** Search key: lowercase, toneless, no spaces ("xuesheng"). */
export function searchKey(pinyin: string): string {
  let out = ''
  for (const c of pinyin.normalize('NFC').toLowerCase()) {
    const hit = MARK_TO_PLAIN[c]
    out += hit ? hit[0] : c
  }
  return out.replace(/u:|v/g, 'ü').replace(/[1-5\s'·-]/g, '')
}

/** Toned key (strict homophones): "xue2sheng5", ü normalized. */
export function toneKey(numbered: string): string {
  return numbered.toLowerCase().replace(/u:|v/g, 'ü').replace(/\s+/g, '')
}
