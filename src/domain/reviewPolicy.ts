/**
 * ReviewPolicy (FR-RATE-01..04, FR-SRS-04, FR-SESSION-01, FR-AUDIO-05). Pur.
 *
 * Interprétations documentées (URD ambiguë) :
 * - « une preuve SRS par entrée et par séance » : appliqué par JOUR LOCAL — une
 *   entrée évaluée aujourd'hui ne revient pas aujourd'hui, même si un pas court
 *   FSRS la rend due (on privilégie une séance ultérieure).
 * - Limite FR-SRS-04 : 5 INTRODUCTIONS (entrée×compétence) par jour local ;
 *   une seule compétence nouvelle par entrée et par jour.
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

/** Disponibilité effective : le contenu et l'audio priment sur l'état stocké. */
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
  /** Entrées ayant déjà un événement évalué aujourd'hui (date locale). */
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
  // Dues : plus ancienne échéance d'abord, compétences entrelacées (reading, writing, listening).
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

  // Nouvelles introductions : ordre de création, une compétence par entrée.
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
  /** Reading/Listening : identité + sens (+ lecture pour Reading) déclarés corrects. */
  recallCorrect?: boolean
  /** Writing FR-WRITE-02 (i) tous présents, (ii) forme correcte, (iii) aucun indice. */
  writing?: { allPresent: boolean; shapeOk: boolean; noHint: boolean }
}

/** Notes autorisées (FR-RATE-01) : une réponse incorrecte ou révélée trop tôt = Again uniquement. */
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

/** Date locale figée au moment de l'événement (FR-ACT-01). */
export function localDateOf(d: Date): { local_date: string; tz_offset_minutes: number } {
  const off = -d.getTimezoneOffset()
  return { local_date: new Date(d.getTime() + off * 60_000).toISOString().slice(0, 10), tz_offset_minutes: off }
}
