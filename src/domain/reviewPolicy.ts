/**
 * ReviewPolicy (FR-RATE-01..04, FR-SRS-04, FR-SESSION-01, FR-AUDIO-05). Pure.
 *
 * No daily limit: the queue never runs dry while the notebook has gradable words.
 * - one skill per entry per session, `max` items per session; sessions can be chained;
 * - order: due → weak (last graded Again/Hard) → new → ahead of schedule (soonest due first);
 * - every grade goes to FSRS, including several on the same day.
 */
export type Skill = 'reading' | 'listening' | 'writing'
export const SKILLS: Skill[] = ['reading', 'writing', 'listening']
export type Grade = 'again' | 'hard' | 'good' | 'easy'
export type StoredAvailability = 'not_introduced' | 'active' | 'blocked_audio' | 'blocked_content'
export type EffectiveAvailability = 'not_introduced' | 'active' | 'blocked_audio' | 'blocked_content'

export const DEFAULT_SESSION_MAX = 20

/** What a review session asks: read the character, write it from its pinyin, or everything. */
export type ReviewMode = 'reading' | 'writing' | 'mix'
export const REVIEW_MODES: ReviewMode[] = ['reading', 'writing', 'mix']
export const MODE_SKILLS: Record<ReviewMode, readonly Skill[]> = { reading: ['reading'], writing: ['writing'], mix: SKILLS }

export interface EntryView { id: string; created_at_utc: string; hasMeaning: boolean }
export interface StateView { entry_revision_id: string; skill: Skill; availability: StoredAvailability; due_at_utc: string | null; hasCard: boolean }

/** Effective availability: content and audio override the stored state. */
export function effectiveAvailability(entry: EntryView, s: StateView, audioVerified: boolean): EffectiveAvailability {
  if (!entry.hasMeaning) return 'blocked_content'
  if (s.skill === 'listening' && !audioVerified) return 'blocked_audio'
  return s.availability === 'active' && s.hasCard ? 'active' : 'not_introduced'
}

export interface QueueItem { entry_revision_id: string; skill: Skill; kind: 'due' | 'weak' | 'new' | 'ahead' }

interface Dated { s: StateView; at: number }

export interface QueueInput {
  entries: EntryView[]
  states: StateView[]
  audioVerified: ReadonlySet<string>
  now: Date
  /** `entryId|skill` keys last graded Again/Hard, hardest first. */
  weak?: readonly string[]
  /** Only the weak cards, whatever their due date. */
  weakOnly?: boolean
  /** Skills asked in this session (default: all). `counts` always covers every skill. */
  skills?: readonly Skill[]
  max?: number
}

export interface Counts { due: Record<Skill, number>; newEligible: number; blockedAudio: number; blockedContent: number }

export function buildQueue(input: QueueInput): { queue: QueueItem[]; counts: Counts } {
  const max = input.max ?? DEFAULT_SESSION_MAX
  const skills = input.skills ?? SKILLS
  const byId = new Map(input.entries.map((e) => [e.id, e]))
  const statesByEntry = new Map<string, StateView[]>()
  for (const s of input.states) if (byId.has(s.entry_revision_id)) (statesByEntry.get(s.entry_revision_id) ?? statesByEntry.set(s.entry_revision_id, []).get(s.entry_revision_id)!).push(s)

  const counts: Counts = { due: { reading: 0, listening: 0, writing: 0 }, newEligible: 0, blockedAudio: 0, blockedContent: 0 }
  const due: Dated[] = []
  const ahead: Dated[] = []
  const nowMs = input.now.getTime()

  for (const s of input.states) {
    const e = byId.get(s.entry_revision_id)
    if (!e) continue
    const av = effectiveAvailability(e, s, input.audioVerified.has(e.id))
    if (av === 'blocked_audio') { counts.blockedAudio++; continue }
    if (av === 'blocked_content') { counts.blockedContent++; continue }
    if (av !== 'active' || !s.due_at_utc) continue
    const at = Date.parse(s.due_at_utc)
    if (at <= nowMs) counts.due[s.skill]++
    if (skills.includes(s.skill)) (at <= nowMs ? due : ahead).push({ s, at })
  }

  const queue: QueueItem[] = []
  const used = new Set<string>()
  const take = (s: StateView, kind: QueueItem['kind']) => {
    if (queue.length >= max || used.has(s.entry_revision_id)) return false
    queue.push({ entry_revision_id: s.entry_revision_id, skill: s.skill, kind })
    used.add(s.entry_revision_id)
    return true
  }
  /** One item per skill in turn (reading, writing, listening), keeping each list's order. */
  const interleave = (lists: Record<Skill, StateView[]>, kind: QueueItem['kind']) => {
    const cursors: Record<Skill, number> = { reading: 0, listening: 0, writing: 0 }
    let progressed = true
    while (queue.length < max && progressed) {
      progressed = false
      for (const k of SKILLS) while (cursors[k] < lists[k].length) if (take(lists[k][cursors[k]++]!, kind)) { progressed = true; break }
    }
  }
  const byDate = (a: Dated, b: Dated) => a.at - b.at || a.s.entry_revision_id.localeCompare(b.s.entry_revision_id)
  const bySkill = (list: StateView[]): Record<Skill, StateView[]> => ({ reading: list.filter((s) => s.skill === 'reading'), writing: list.filter((s) => s.skill === 'writing'), listening: list.filter((s) => s.skill === 'listening') })

  const stateByKey = new Map([...due, ...ahead].map(({ s }) => [`${s.entry_revision_id}|${s.skill}`, s]))
  const takeWeak = () => { for (const k of input.weak ?? []) { const s = stateByKey.get(k); if (s) take(s, 'weak') } }
  if (input.weakOnly) { takeWeak(); return { queue, counts } }

  interleave(bySkill(due.sort(byDate).map((d) => d.s)), 'due')
  takeWeak()

  // New: creation order; an entry's next skill only opens once the previous one is introduced.
  const fresh: StateView[] = []
  for (const e of [...input.entries].sort((a, b) => a.created_at_utc.localeCompare(b.created_at_utc) || a.id.localeCompare(b.id))) {
    const states = statesByEntry.get(e.id) ?? []
    const next = skills.map((k) => states.find((s) => s.skill === k)).find((s) => s && effectiveAvailability(e, s, input.audioVerified.has(e.id)) === 'not_introduced')
    if (next) fresh.push(next)
  }
  counts.newEligible = fresh.length
  interleave(bySkill(fresh), 'new')

  for (const d of ahead.sort(byDate)) take(d.s, 'ahead')
  return { queue, counts }
}

export interface GradeContext {
  skill: Skill
  solutionRevealedEarly: boolean
  /** Reading/Listening: identity + meaning (+ reading for Reading) declared correct. */
  recallCorrect?: boolean
  /** Writing FR-WRITE-02: (i) all present, (ii) correct form, (iii) no hint. */
  writing?: { allPresent: boolean; shapeOk: boolean; noHint: boolean }
}

/** Allowed grades (FR-RATE-01): an incorrect or prematurely revealed answer = Again only. */
export function allowedGrades(c: GradeContext): Grade[] {
  if (c.solutionRevealedEarly) return ['again']
  if (c.skill === 'writing') {
    const w = c.writing
    return w && w.allPresent && w.shapeOk && w.noHint ? ['again', 'hard', 'good', 'easy'] : ['again']
  }
  return c.recallCorrect ? ['again', 'hard', 'good', 'easy'] : ['again']
}

export const GRADE_LABELS: Record<Grade, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' }

/** Local date frozen at event time (FR-ACT-01). */
export function localDateOf(d: Date): { local_date: string; tz_offset_minutes: number } {
  const off = -d.getTimezoneOffset()
  return { local_date: new Date(d.getTime() + off * 60_000).toISOString().slice(0, 10), tz_offset_minutes: off }
}
