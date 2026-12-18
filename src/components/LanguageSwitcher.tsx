import { LANGS, isLang, useI18n } from '../i18n'
import { updateSettings } from '../lib/settings'

/** Compact language picker. Each option is written in its own language and script. */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t, lang } = useI18n()
  return (
    <label className={className}>
      <span className="sr-only">{t('lang.label')}</span>
      <select value={lang} className="input-game cursor-pointer rounded-lg px-2 py-1 text-sm font-bold"
        onChange={(e) => isLang(e.target.value) && updateSettings({ language: e.target.value })}>
        {LANGS.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
      </select>
    </label>
  )
}
