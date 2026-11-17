/**
 * SchedulerAdapter — the only boundary with ts-fsrs v6.
 *
 * Notes (verified against ts-fsrs 6.0.0):
 * - `DefaultScheduler()` is async, FSRS-7 by default, 34 weights.
 * - The card holds `Date` objects (`dueAt`, `lastReviewAt`): a plain
 *   JSON.parse makes `review()` fail ("Expected valid Date"). Hence the
 *   explicit (de)serialization below.
 */
import { DefaultScheduler, Rating } from 'ts-fsrs'

export const SCHEDULER_LIBRARY = 'ts-fsrs'
export const SCHEDULER_LIBRARY_VERSION = '6.0.0'
export const SCHEDULER_MODEL = 'FSRS-7'

/** Frozen configuration; any change = new identifier + migration. */
export const SCHEDULER_CONFIG = {
  version: 'FSRS-7',
  desiredRetention: 0.9,
  enableShortTerm: true,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  enableFuzz: false,
  maximumInterval: 36_500,
} as const
export const SCHEDULER_CONFIG_ID = 'fsrs7-r090-ls1m10m-rl10m-nofuzz-v1'

export type Grade = 'again' | 'hard' | 'good' | 'easy'
const GRADE_TO_RATING = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const

type Scheduler = Awaited<ReturnType<typeof createScheduler>>
export type SchedulerCard = ReturnType<Scheduler['newCard']>

export function createScheduler() {
  return DefaultScheduler({ ...SCHEDULER_CONFIG, learningSteps: [...SCHEDULER_CONFIG.learningSteps], relearningSteps: [...SCHEDULER_CONFIG.relearningSteps] })
}

const DATE_FIELDS = ['dueAt', 'lastReviewAt'] as const

/** Carte → JSON stable (dates ISO UTC). */
export function serializeCard(card: SchedulerCard): string {
  return JSON.stringify(card, (_key, value: unknown) => (value instanceof Date ? value.toISOString() : value))
}

/** JSON → carte utilisable par `review()`. Rejette toute date invalide. */
export function deserializeCard(json: string): SchedulerCard {
  const raw = JSON.parse(json) as Record<string, unknown>
  for (const field of DATE_FIELDS) {
    const v = raw[field]
    if (v === null || v === undefined) continue
    if (typeof v !== 'string') throw new Error(`Champ ${field} invalide`)
    const d = new Date(v)
    if (Number.isNaN(d.getTime())) throw new Error(`Date invalide pour ${field}: ${v}`)
    raw[field] = d
  }
  return raw as unknown as SchedulerCard
}

export function newCard(scheduler: Scheduler, now: Date): SchedulerCard {
  return scheduler.newCard({ now })
}

export function reviewCard(scheduler: Scheduler, card: SchedulerCard, grade: Grade, now: Date): SchedulerCard {
  return scheduler.review({ card, grade: GRADE_TO_RATING[grade], now }).card
}

/** Fields compared for reproducibility (cardId is random). */
export function comparable(card: SchedulerCard) {
  const { cardId: _ignored, ...rest } = card as SchedulerCard & { cardId?: string }
  return JSON.parse(serializeCard(rest as SchedulerCard)) as Record<string, unknown>
}

/**
 * Reference sequence: fixed timestamps, each step restarts from a
 * serialized then deserialized card (simulates persistence + restart).
 */
export const GOLDEN_SEQUENCE: ReadonlyArray<{ grade: Grade; at: string }> = [
  { grade: 'again', at: '2026-01-01T08:00:00.000Z' },
  { grade: 'hard', at: '2026-01-01T08:01:30.000Z' },
  { grade: 'good', at: '2026-01-01T08:12:00.000Z' },
  { grade: 'good', at: '2026-01-02T19:00:00.000Z' },
  { grade: 'again', at: '2026-01-09T07:30:00.000Z' },
  { grade: 'good', at: '2026-01-09T07:45:00.000Z' },
  { grade: 'easy', at: '2026-01-12T21:00:00.000Z' },
  { grade: 'hard', at: '2026-02-20T12:00:00.000Z' },
]

export async function runGoldenSequence() {
  const scheduler = await createScheduler()
  let json = serializeCard(newCard(scheduler, new Date('2026-01-01T07:59:00.000Z')))
  const steps: Record<string, unknown>[] = []
  for (const step of GOLDEN_SEQUENCE) {
    const card = reviewCard(scheduler, deserializeCard(json), step.grade, new Date(step.at))
    json = serializeCard(card)
    steps.push(comparable(deserializeCard(json)))
  }
  return steps
}
