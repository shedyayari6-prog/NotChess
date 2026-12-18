// Supported languages. Kept free of dictionaries so settings and tests can import it cheaply.
export const LANGS = [
  { code: 'en', label: 'English', dir: 'ltr', locale: 'en' },
  { code: 'fr', label: 'Français', dir: 'ltr', locale: 'fr' },
  // Latin digits (0-9) are the everyday choice in the Maghreb and match the board coordinates.
  { code: 'ar', label: 'العربية', dir: 'rtl', locale: 'ar-u-nu-latn' },
] as const

export type Lang = (typeof LANGS)[number]['code']
export const isLang = (value: unknown): value is Lang => LANGS.some((l) => l.code === value)
export const langInfo = (lang: Lang) => LANGS.find((l) => l.code === lang)!

/** First supported language in the browser's preference list, else English. */
export function detectLang(preferred?: readonly string[]): Lang {
  const list = preferred ?? (typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language])
  for (const tag of list) {
    const base = String(tag).toLowerCase().split('-')[0]
    if (isLang(base)) return base
  }
  return 'en'
}
