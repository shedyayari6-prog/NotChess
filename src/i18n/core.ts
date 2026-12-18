import { ar } from './ar'
import { content, patterns, TIERS } from './content'
import { en, type Entry, type Key } from './en'
import { EVENT_PATTERNS } from './events'
import { fr } from './fr'
import { langInfo, type Lang } from './langs'

export type Params = Record<string, string | number>
const dictionaries: Record<Lang, Record<string, Entry>> = { en, fr, ar }
const fill = (text: string, params: Params) => text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole))

export function createI18n(lang: Lang) {
  const { dir, locale } = langInfo(lang)
  const dict = dictionaries[lang]
  const plurals = new Intl.PluralRules(locale)
  const numbers = new Intl.NumberFormat(locale)
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const dateTimes = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  /** A UI string by key. Pass `count` to pick the plural form. Falls back to English. */
  function t(key: Key, params: Params = {}): string {
    const entry = dict[key] ?? en[key]
    const text = typeof entry === 'string' ? entry : (entry[plurals.select(Number(params.count))] ?? entry.other)
    return fill(text, params)
  }

  /** Content that arrives as English text (catalog, database rows, server messages). Unknown text is returned as is. */
  function tx(text: string): string {
    if (lang === 'en' || !text) return text
    const known = content[lang]
    if (Object.hasOwn(known, text)) return known[text]
    // A rank is a tier plus a division ("Gold II"); only "Master" stands alone, so the currency "Gold" is not mistaken for a rank.
    const tier = /^(Bronze|Silver|Gold|Platinum|Diamond) (I{1,3})$|^(Master)$/.exec(text)
    if (tier) return `${TIERS[lang][tier[1] ?? tier[3]]}${tier[2] ? ` ${tier[2]}` : ''}`
    for (const [pattern, templates] of patterns) {
      const match = pattern.exec(text)
      if (match) return templates[lang].replace(/\$(\d)/g, (_whole: string, i: string) => tx(match[Number(i)] ?? ''))
    }
    return text
  }

  /** An engine event sentence (see events.ts). */
  function event(text: string): string {
    if (lang === 'en') return text
    for (const [pattern, key, names] of EVENT_PATTERNS) {
      const match = pattern.exec(text)
      if (match) return t(key, Object.fromEntries(names.map((name, i) => [name, match[i + 1]])))
    }
    return text
  }

  return {
    lang, dir, t, tx, event,
    n: (value: number) => numbers.format(value),
    date: (value: string | number | Date) => dates.format(new Date(value)),
    dateTime: (value: string | number | Date) => dateTimes.format(new Date(value)),
    /** A rarity as stored in data ("legendary", "Legendary"), translated and capitalised. */
    rarity: (r: string) => tx(r.charAt(0).toUpperCase() + r.slice(1).toLowerCase()),
    /** "Bronze III" for a rank, translated. */
    rank: (r: { tier: string; division: string | null }) => tx(r.division ? `${r.tier} ${r.division}` : r.tier),
  }
}

export type I18n = ReturnType<typeof createI18n>
const cache = new Map<Lang, I18n>()
export const getI18nFor = (lang: Lang): I18n => {
  let instance = cache.get(lang)
  if (!instance) cache.set(lang, (instance = createI18n(lang)))
  return instance
}
