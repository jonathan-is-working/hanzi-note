import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createScheduler, replayCard, type Grade, deserializeCard, newCard, reviewCard, runGoldenSequence, serializeCard, comparable } from '../fsrs'

const GOLDEN = fileURLToPath(new URL('../fixtures/fsrs-golden.json', import.meta.url))

describe('SchedulerAdapter ts-fsrs v6', () => {
  it('rejects raw JSON cards in review()', async () => {
    const s = await createScheduler()
    const now = new Date('2026-01-01T00:00:00.000Z')
    const raw = JSON.parse(JSON.stringify(newCard(s, now)))
    expect(() => reviewCard(s, raw, 'good', now)).toThrow()
  })

  it('round-trips serialization losslessly', async () => {
    const s = await createScheduler()
    const c = reviewCard(s, newCard(s, new Date('2026-01-01T00:00:00.000Z')), 'good', new Date('2026-01-01T00:00:00.000Z'))
    const back = deserializeCard(serializeCard(c))
    expect(serializeCard(back)).toBe(serializeCard(c))
    expect(back.dueAt).toBeInstanceOf(Date)
  })

  it('resuming from JSON equals continuing in memory', async () => {
    const s = await createScheduler()
    const t0 = new Date('2026-01-01T00:00:00.000Z'), t1 = new Date('2026-01-03T00:00:00.000Z')
    const c = reviewCard(s, newCard(s, t0), 'good', t0)
    expect(comparable(reviewCard(s, deserializeCard(serializeCard(c)), 'hard', t1))).toEqual(comparable(reviewCard(s, c, 'hard', t1)))
  })

  it('rejects an invalid date', () => {
    expect(() => deserializeCard('{"dueAt":"pas une date"}')).toThrow(/Date invalide/)
  })

  it('matches the golden reference sequence', async () => {
    const steps = await runGoldenSequence()
    if (!existsSync(GOLDEN) || process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, JSON.stringify(steps, null, 2) + '\n')
    expect(steps).toEqual(JSON.parse(readFileSync(GOLDEN, 'utf8')))
  })

  it('fast pace: no interval above 2 days, whatever the grades', async () => {
    const s = await createScheduler('fast')
    for (const g of ['good', 'easy'] as Grade[]) {
      let at = new Date('2026-12-29T08:00:00.000Z'), c = newCard(s, at)
      for (let i = 0; i < 12; i++) { c = reviewCard(s, c, g, at); expect(c.dueAt.getTime() - at.getTime()).toBeLessThanOrEqual(2 * 86_400_000); at = c.dueAt }
    }
  })

  it('replaying the history gives the live card, and changing pace is reversible', async () => {
    const history = (['good', 'again', 'good', 'easy', 'hard'] as Grade[]).map((rating, i) => ({ rating, reviewed_at_utc: new Date(Date.UTC(2026, 11, 20 + i, 8)).toISOString() }))
    const normal = await createScheduler('normal'), fast = await createScheduler('fast')
    let live = newCard(normal, new Date(history[0]!.reviewed_at_utc))
    for (const e of history) live = reviewCard(normal, deserializeCard(serializeCard(live)), e.rating, new Date(e.reviewed_at_utc))
    expect(comparable(replayCard(normal, history)!)).toEqual(comparable(live))
    const sped = replayCard(fast, history)!
    expect(sped.stability).toBeCloseTo(live.stability, 6)
    expect(sped.dueAt.getTime()).toBeLessThan(live.dueAt.getTime())
    expect(replayCard(fast, [])).toBeNull()
  })

  it('is deterministic across runs', async () => {
    expect(await runGoldenSequence()).toEqual(await runGoldenSequence())
  })
})
