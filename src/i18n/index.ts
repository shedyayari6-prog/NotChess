import { useSettings } from '../hooks/useSettings'
import { getSettings } from '../lib/settings'
import { getI18nFor, type I18n } from './core'

export { LANGS, isLang, detectLang, type Lang } from './langs'
export type { I18n } from './core'
export type { Key } from './en'
export { Rich } from './Rich'

/** Translation helpers for the current language. Re-renders the component when the language changes. */
export const useI18n = (): I18n => getI18nFor(useSettings().language)
/** For code outside React components. Does not update by itself. */
export const getI18n = (): I18n => getI18nFor(getSettings().language)
