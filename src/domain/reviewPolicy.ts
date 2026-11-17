/**
 * ReviewPolicy (FR-RATE-01..04, FR-SRS-04, FR-SESSION-01, FR-AUDIO-05). Pure.
 *
 * Documented interpretations:
 * - "one SRS grade per entry per session" is applied per LOCAL DAY — an
 *   entry graded today does not come back today, even if a short FSRS step
 *   makes it due (a later session is preferred).
 * - FR-SRS-04 limit: 5 INTRODUCTIONS (entry×skill) per local day;
 *   a single new skill per entry per day.
 */
export type Skill = 'reading' | 'listening' | 'writing'
export const SKILLS: Skill[] = ['reading', 'writing', 'listening']
export type Grade = 'again' | 'hard' | 'good' | 'easy'
export type StoredAvailability = 'not_introduced' | 'active' | 'blocked_audio' | 'blocked_content'
export type EffectiveAvailability = 'not_introduced' | 'active' | 'blocked_audio' | 'blocked_content'

export const DEFAULT_NEW_PER_DAY = 5
export const DEFAULT_SESSION_MAX = 20

export interface EntryView { id: string; created_at_utc: string; hasMeaning: boolean }
export interface StateView { entry_revision_id: string; skill: Skill; availability: StoredAvailability; due_at_utc: string | null; hasCard: boolean }

/** Effective availability: content and audio override the stored state. */
export function effectiveAvailability(entry: EntryView, s: StateView, audioVerified: boolean): EffectiveAvailability {
  if (!entry.hasMeaning) return 'blocked_content'
  if (s.skill === 'listening' && !audioVerified) return 'blocked_audio'
  return s.availability === 'active' && s.hasCard ? 'active' : 'not_introduced'
}

export interface QueueItem { entry_revision_id: string; skill: Skill; kind: 'due' | 'new' }

export interface QueueInput {
  entries: EntryView[]
  states: StateView[]
  audioVerified: ReadonlySet<string>
  /** Entries that already have a graded event today (local date). */
  reviewedToday: ReadonlySet<string>
  introducedTodayCount: number
  now: Date
  newPerDay?: number
  max?: number
}

export interface Counts { due: Record<Skill, number>; newEligible: number; blockedAudio: number; blockedContent: number; doneToday: number }

export function buildQueue(input: QueueInput): { queue: QueueItem[]; counts: Counts } {
  const newPerDay = input.newPerDay ?? DEFAULT_NEW_PER_DAY
  const max = input.max ?? DEFAULT_SESSION_MAX
  const byId = new Map(input.entries.map((e) => [e.id, e]))
  const statesByEntry = new Map<string, StateView[]>()
  for (const s of input.states) if (byId.has(s.entry_revision_id)) (statesByEntry.get(s.entry_revision_id) ?? statesByEntry.set(s.entry_revision_id, []).get(s.entry_revision_id)!).push(s)

  const counts: Counts = { due: { reading: 0, listening: 0, writing: 0 }, newEligible: 0, blockedAudio: 0, blockedContent: 0, doneToday: input.reviewedToday.size }
  const dueBySkill: Record<Skill, Array<{ s: StateView; due: number }>> = { reading: [], listening: [], writing: [] }
  const nowMs = input.now.getTime()

  for (const s of input.states) {
    const e = byId.get(s.entry_revision_id)
    if (!e) continue
    const av = effectiveAvailability(e, s, input.audioVerified.has(e.id))
    if (av === 'blocked_audio') { counts.blockedAudio++; continue }
    if (av === 'blocked_content') { counts.blockedContent++; continue }
    if (av !== 'active' || !s.due_at_utc) continue
    const due = Date.parse(s.due_at_utc)
    if (due <= nowMs) {
      counts.due[s.skill]++
      if (!input.reviewedToday.has(e.id)) dueBySkill[s.skill].push({ s, due })
    }
  }

  const queue: QueueItem[] = []
  const used = new Set<string>(input.reviewedToday)
  // Due: oldest due date first, skills interleaved (reading, writing, listening).
  for (const k of SKILLS) dueBySkill[k].sort((a, b) => a.due - b.due || a.s.entry_revision_id.localeCompare(b.s.entry_revision_id))
  const cursors: Record<Skill, number> = { reading: 0, listening: 0, writing: 0 }
  let progressed = true
  while (queue.length < max && progressed) {
    progressed = false
    for (const k of SKILLS) {
      const list = dueBySkill[k]
      while (cursors[k] < list.length && used.has(list[cursors[k]]!.s.entry_revision_id)) cursors[k]++
      const next = list[cursors[k]]
      if (next && queue.length < max) {
        queue.push({ entry_revision_id: next.s.entry_revision_id, skill: k, kind: 'due' })
        used.add(next.s.entry_revision_id); cursors[k]++; progressed = true
      }
    }
  }

  // New introductions: creation order, one skill per entry.
  let budget = Math.max(0, newPerDay - input.introducedTodayCount)
  const ordered = [...input.entries].sort((a, b) => a.created_at_utc.localeCompare(b.created_at_utc) || a.id.localeCompare(b.id))
  for (const e of ordered) {
    const states = statesByEntry.get(e.id) ?? []
    const next = SKILLS.map((k) => states.find((s) => s.skill === k)).find((s) => s && effectiveAvailability(e, s, input.audioVerified.has(e.id)) === 'not_introduced')
    if (!next) continue
    counts.newEligible++
    if (budget > 0 && queue.length < max && !used.has(e.id)) {
      queue.push({ entry_revision_id: e.id, skill: next.skill, kind: 'new' })
      used.add(e.id); budget--
    }
  }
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

export const GRADE_LABELS: Record<Grade, { label: string; help: string }> = {
  again: { label: 'Again', help: 'raté, incomplet ou solution vue avant de répondre' },
  hard: { label: 'Hard', help: 'correct mais retrouvé difficilement, sans aide' },
  good: { label: 'Good', help: 'correct et autonome' },
  easy: { label: 'Easy', help: 'immédiat — confirmation demandée' },
}

/** Local date frozen at event time (FR-ACT-01). */
export function localDateOf(d: Date): { local_date: string; tz_offset_minutes: number } {
  const off = -d.getTimezoneOffset()
  return { local_date: new Date(d.getTime() + off * 60_000).toISOString().slice(0, 10), tz_offset_minutes: off }
}
