import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createScheduler, deserializeCard, newCard, reviewCard, runGoldenSequence, serializeCard, comparable } from '../fsrs'

const GOLDEN = fileURLToPath(new URL('../fixtures/fsrs-golden.json', import.meta.url))

describe('SchedulerAdapter ts-fsrs v6', () => {
  it('reproduit le constat M0 : JSON brut non accepté par review()', async () => {
    const s = await createScheduler()
    const now = new Date('2026-01-01T00:00:00.000Z')
    const raw = JSON.parse(JSON.stringify(newCard(s, now)))
    expect(() => reviewCard(s, raw, 'good', now)).toThrow()
  })

  it('sérialisation aller-retour sans perte', async () => {
    const s = await createScheduler()
    const c = reviewCard(s, newCard(s, new Date('2026-01-01T00:00:00.000Z')), 'good', new Date('2026-01-01T00:00:00.000Z'))
    const back = deserializeCard(serializeCard(c))
    expect(serializeCard(back)).toBe(serializeCard(c))
    expect(back.dueAt).toBeInstanceOf(Date)
  })

  it('reprendre depuis JSON = continuer en mémoire', async () => {
    const s = await createScheduler()
    const t0 = new Date('2026-01-01T00:00:00.000Z'), t1 = new Date('2026-01-03T00:00:00.000Z')
    const c = reviewCard(s, newCard(s, t0), 'good', t0)
    expect(comparable(reviewCard(s, deserializeCard(serializeCard(c)), 'hard', t1))).toEqual(comparable(reviewCard(s, c, 'hard', t1)))
  })

  it('rejette une date invalide', () => {
    expect(() => deserializeCard('{"dueAt":"pas une date"}')).toThrow(/Date invalide/)
  })

  it('séquence de référence identique au fichier golden (comparé aussi dans la WebView)', async () => {
    const steps = await runGoldenSequence()
    if (!existsSync(GOLDEN) || process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, JSON.stringify(steps, null, 2) + '\n')
    expect(steps).toEqual(JSON.parse(readFileSync(GOLDEN, 'utf8')))
  })

  it('la séquence est déterministe (2 exécutions)', async () => {
    expect(await runGoldenSequence()).toEqual(await runGoldenSequence())
  })
})
