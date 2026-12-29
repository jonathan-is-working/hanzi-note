/**
 * Mastery (pure): where are the difficulties? Based on the LATEST grade of each
 * skill, so a word leaves the difficult list as soon as it is graded Good again.
 */
import { SKILLS, type Grade, type Skill } from './reviewPolicy'

export interface GradeInfo { last: Grade; misses: number }
export type GradeBook = ReadonlyMap<string, GradeInfo>
export const skillKey = (entryId: string, skill: string) => `${entryId}|${skill}`
export const isGood = (g: Grade) => g === 'good' || g === 'easy'

/** Events must be sorted from oldest to newest. */
export function gradeBook(events: ReadonlyArray<{ entry_revision_id: string; skill: string; rating: string }>): GradeBook {
  const book = new Map<string, GradeInfo>()
  for (const e of events) {
    const k = skillKey(e.entry_revision_id, e.skill)
    book.set(k, { last: e.rating as Grade, misses: (book.get(k)?.misses ?? 0) + (e.rating === 'again' ? 1 : 0) })
  }
  return book
}

export interface Difficulty { id: string; skills: Skill[]; misses: number }
export interface Mastery { good: number; unseen: number; hard: Difficulty[] }

/** good = every gradable skill last graded Good/Easy; hard = at least one Again/Hard; unseen = the rest. */
export function masteryOf(entryIds: readonly string[], book: GradeBook, listening: boolean): Mastery {
  const skills = SKILLS.filter((k) => listening || k !== 'listening')
  const m: Mastery = { good: 0, unseen: 0, hard: [] }
  for (const id of entryIds) {
    const infos = skills.map((skill) => ({ skill, info: book.get(skillKey(id, skill)) }))
    const weak = infos.filter((x) => x.info && !isGood(x.info.last)).map((x) => x.skill)
    if (weak.length) m.hard.push({ id, skills: weak, misses: infos.reduce((n, x) => n + (x.info?.misses ?? 0), 0) })
    else if (infos.every((x) => x.info)) m.good++
    else m.unseen++
  }
  m.hard.sort((a, b) => b.misses - a.misses || b.skills.length - a.skills.length)
  return m
}

/** Again/Hard: the card comes back a few cards later in the same session, until Good. */
export const REQUEUE_GAP = 4
export function requeue<T>(queue: readonly T[], index: number, item: T, gap = REQUEUE_GAP): T[] {
  const at = Math.min(index + 1 + gap, queue.length)
  return [...queue.slice(0, at), item, ...queue.slice(at)]
}
