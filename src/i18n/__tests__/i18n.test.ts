import { afterEach, describe, expect, it } from 'vitest'
import { en } from '../en'
import { fr } from '../fr'
import { lang, meaningOf, meaningField, setLang, t } from '..'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('i18n', () => {
  afterEach(() => setLang('en'))

  it('has the same keys and placeholders in every catalog', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort())
    for (const k of Object.keys(en) as Array<keyof typeof en>) expect(placeholders(fr[k])).toEqual(placeholders(en[k]))
  })

  it('switches language and interpolates parameters', () => {
    setLang('fr')
    expect(lang()).toBe('fr')
    expect(t('add.added', { word: '学生' })).toBe('« 学生 » ajouté au carnet')
    setLang('en')
    expect(t('add.added', { word: '学生' })).toBe('“学生” added to the notebook')
  })

  it('applies plural rules per language', () => {
    setLang('en')
    expect(t('import.saved', { n: 0 })).toBe('0 words added to the notebook')
    expect(t('import.saved', { n: 1 })).toBe('1 word added to the notebook')
    setLang('fr')
    expect(t('import.saved', { n: 0 })).toBe('0 mot ajouté au carnet')
    expect(t('import.saved', { n: 2 })).toBe('2 mots ajoutés au carnet')
  })

  it('falls back to the key for unknown messages', () => expect(t('missing.key')).toBe('missing.key'))

  it('shows the meaning in the interface language, tagging the fallback', () => {
    const both = { meaning_fr: 'étudiant', meaning_en: 'student' }
    setLang('en')
    expect(meaningOf(both)).toBe('student')
    expect(meaningOf({ meaning_fr: 'étudiant', meaning_en: null }, true)).toBe('FR: étudiant')
    expect(meaningField()).toBe('meaning_en')
    setLang('fr')
    expect(meaningOf(both)).toBe('étudiant')
    expect(meaningOf({ meaning_fr: null, meaning_en: 'student' }, true)).toBe('EN: student')
    expect(meaningOf({ meaning_fr: null, meaning_en: null })).toBeNull()
  })
})
