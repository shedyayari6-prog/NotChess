import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from './ar'
import { createI18n } from './core'
import { ROWS } from './content'
import { en, type Entry } from './en'
import { EVENT_PATTERNS } from './events'
import { fr } from './fr'
import { detectLang } from './langs'

const dictionaries = { en, fr, ar } as Record<string, Record<string, Entry>>
const forms = (e: Entry) => (typeof e === 'string' ? [e] : Object.values(e))
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
// The plural categories each language needs (CLDR).
const CATEGORIES: Record<string, string[]> = { en: ['one', 'other'], fr: ['one', 'many', 'other'], ar: ['zero', 'one', 'two', 'few', 'many', 'other'] }

describe('dictionaries', () => {
  for (const lang of ['fr', 'ar']) {
    it(`${lang} has exactly the English keys`, () => {
      expect(Object.keys(dictionaries[lang]).sort()).toEqual(Object.keys(en).sort())
    })
    it(`${lang} keeps every {placeholder} of the English text`, () => {
      for (const [key, entry] of Object.entries(en)) {
        const wanted = typeof entry === 'string' ? placeholders(entry) : placeholders(entry.other)
        for (const form of forms(dictionaries[lang][key])) {
          // A plural form may spell a number out (“one day”), so `count` is allowed to be absent.
          const got = placeholders(form).split(',').filter((p) => p !== 'count' || wanted.includes('count')).join(',')
          const need = wanted.split(',').filter((p) => p !== 'count').join(',')
          expect(got.split(',').filter((p) => p !== 'count').join(','), `${lang}:${key}`).toBe(need)
        }
      }
    })
  }
  for (const lang of ['en', 'fr', 'ar']) {
    it(`${lang} plural entries define the forms the language needs`, () => {
      for (const [key, entry] of Object.entries(dictionaries[lang])) {
        if (typeof entry === 'string') continue
        const needed = CATEGORIES[lang].filter((c) => c !== 'many' || lang === 'ar')
        for (const c of needed) expect(entry, `${lang}:${key} needs "${c}"`).toHaveProperty(c)
      }
    })
  }
  it('has no empty text', () => {
    for (const lang of ['en', 'fr', 'ar']) for (const [key, e] of Object.entries(dictionaries[lang])) for (const f of forms(e)) expect(f.trim(), `${lang}:${key}`).not.toBe('')
  })
})

describe('translating', () => {
  it('fills parameters and picks plural forms', () => {
    expect(createI18n('en').t('pass.daysLeft', { count: 1 })).toBe('1 day remaining')
    expect(createI18n('en').t('pass.daysLeft', { count: 5 })).toBe('5 days remaining')
    expect(createI18n('fr').t('pass.daysLeft', { count: 0 })).toBe('0 jour restant')
    const a = createI18n('ar')
    expect([0, 1, 2, 3, 11, 100].map((count) => a.t('pass.claimedMany', { count }))).toEqual([
      'تم استلام 0 مكافأة', 'تم استلام مكافأة واحدة', 'تم استلام مكافأتين', 'تم استلام 3 مكافآت', 'تم استلام 11 مكافأة', 'تم استلام 100 مكافأة',
    ])
  })
  it('leaves unknown parameters visible instead of breaking', () => {
    expect(createI18n('en').t('pass.spend', { elite: 'Elite', season: 'S1' })).toContain('{price}')
  })
  it('translates catalog and database text, and falls back to English', () => {
    const f = createI18n('fr'), a = createI18n('ar')
    expect(f.tx('Phoenix')).toBe('Phénix')
    expect(a.tx('Phoenix')).toBe('العنقاء')
    expect(f.tx('Brand new item')).toBe('Brand new item')
    expect(createI18n('en').tx('Phoenix')).toBe('Phoenix')
  })
  it('translates text with numbers and names inside', () => {
    const f = createI18n('fr'), a = createI18n('ar')
    expect(f.tx('Season 3')).toBe('Saison 3')
    expect(f.tx('75 Gold')).toBe('75 Or')
    expect(a.tx('120 Fragments')).toBe('120 شظايا')
    expect(f.tx('Not enough Gems.')).toBe('Pas assez de Gemmes.')
    expect(f.tx('You do not own Dragon')).toBe('Vous ne possédez pas Dragon.')
    expect(a.tx('Reach level 7 to claim this reward')).toContain('7')
  })
  it('shows ranks as tiers, but keeps “Gold” the currency a currency', () => {
    const f = createI18n('fr')
    expect(f.rank({ tier: 'Silver', division: 'II' })).toBe('Argent II')
    expect(f.rank({ tier: 'Master', division: null })).toBe('Maître')
    expect(f.tx('Gold')).toBe('Or')
    expect(createI18n('ar').tx('Gold II')).toBe('ذهبي II')
  })
  it('translates engine events', () => {
    const f = createI18n('fr')
    expect(f.event('Phoenix rose again on e4.')).toBe('Le Phénix renaît de ses cendres en e4.')
    expect(f.event('Guardian on d2 sacrificed itself to save e3.')).toContain('d2')
    expect(f.event('Something unknown')).toBe('Something unknown')
  })
  it('formats numbers and dates for the language, with Latin digits in Arabic', () => {
    expect(createI18n('ar').n(1234)).toMatch(/^1.234$/)
    expect(createI18n('ar').date('2026-12-18T12:00:00Z')).toMatch(/2026/)
    expect(createI18n('en').n(1234)).toBe('1,234')
  })
})

describe('content table', () => {
  it('has no duplicate English text', () => {
    const seen = new Set<string>()
    for (const [text] of ROWS) { expect(seen.has(text), text).toBe(false); seen.add(text) }
  })
  it('keeps {placeholders} identical in all three languages', () => {
    for (const [text, f, a] of ROWS) { expect(placeholders(f), text).toBe(placeholders(text)); expect(placeholders(a), text).toBe(placeholders(text)) }
  })
})

describe('engine events', () => {
  // If someone adds an event to the engine, this fails until it has a translation.
  const source = readFileSync(new URL('../engine/notchess.ts', import.meta.url), 'utf8')
  const lines = source.split('\n').filter((l) => l.includes('events.push('))
  const literals = lines.flatMap((l) => [...l.matchAll(/(['"`])((?:(?!\1).)*)\1/g)].map((m) => m[2]))
    .filter((s) => /[a-z]{3}/.test(s) && s.includes(' '))
    .map((s) => s.replace(/\$\{[^}]+\}/g, 'e4'))
  it('finds the engine events', () => expect(literals.length).toBeGreaterThanOrEqual(8))
  for (const sentence of literals) {
    it(`translates: ${sentence}`, () => {
      expect(EVENT_PATTERNS.some(([re]) => re.test(sentence))).toBe(true)
      expect(createI18n('ar').event(sentence)).not.toBe(sentence)
    })
  }
})

describe('language detection', () => {
  it('picks the first supported language', () => {
    expect(detectLang(['fr-TN', 'en'])).toBe('fr')
    expect(detectLang(['ar-TN'])).toBe('ar')
    expect(detectLang(['de', 'ar'])).toBe('ar')
    expect(detectLang(['de'])).toBe('en')
    expect(detectLang([])).toBe('en')
  })
})
