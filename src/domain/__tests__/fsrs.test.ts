import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createScheduler, deserializeCard, newCard, reviewCard, runGoldenSequence, serializeCard, comparable } from '../fsrs'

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

  it('is deterministic across runs', async () => {
    expect(await runGoldenSequence()).toEqual(await runGoldenSequence())
  })
})
