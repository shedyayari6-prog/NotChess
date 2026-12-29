import { Link } from 'react-router'
import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { useAuth } from '../hooks/useAuth'
import { useSettings } from '../hooks/useSettings'
import { useI18n, type Key } from '../i18n'
import { BOARD_THEMES, type Settings, updateSettings } from '../lib/settings'
import { play } from '../lib/sound'
import { logout, setPassword } from '../services/account'

export function SettingsPage() {
  const s = useSettings()
  const { t, tx } = useI18n()
  const email = useAuth().session?.user.email
  const [msg, setMsg] = useState('')
  const toggle = (key: 'sound' | 'music' | 'showLegalMoves' | 'autoQueen', label: Key) => (
    <label className="flex items-center gap-2"><input type="checkbox" checked={s[key]} onChange={(e) => updateSettings({ [key]: e.target.checked })} />{t(label)}</label>
  )
  const slider = (key: 'volume' | 'musicVolume', label: Key) => (
    <label className="block">{t(label)}
      <input type="range" min={0} max={1} step={0.05} value={s[key]} className="ms-2 align-middle"
        onChange={(e) => updateSettings({ [key]: Number(e.target.value) } as Partial<Settings>)} onPointerUp={() => key === 'volume' && play('move')} />
    </label>
  )
  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget), pw = String(f.get('password'))
    if (pw !== f.get('confirm')) return setMsg('Passwords do not match.')
    try { await setPassword(pw); setMsg('Password updated.'); e.currentTarget.reset() } catch (err) { setMsg((err as Error).message) }
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="font-display text-3xl text-gold">{t('settings.title')}</h1>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">{t('settings.language')}</h2>
        <p className="text-sm opacity-80">{t('settings.languageHint')}</p>
        <LanguageSwitcher />
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">{t('settings.sound')}</h2>
        {toggle('sound', 'settings.effects')}{slider('volume', 'settings.effectsVolume')}
        {toggle('music', 'settings.music')}{slider('musicVolume', 'settings.musicVolume')}
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">{t('settings.animation')}</h2>
        <label>{t('settings.motion')}{' '}
          <select value={s.motion} onChange={(e) => updateSettings({ motion: e.target.value as Settings['motion'] })} className="input-game p-2">
            <option value="full">{t('settings.motionFull')}</option><option value="reduced">{t('settings.motionReduced')}</option><option value="off">{t('settings.motionOff')}</option>
          </select>
        </label>
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">{t('settings.gameplay')}</h2>
        {toggle('showLegalMoves', 'settings.legalMoves')}{toggle('autoQueen', 'settings.autoQueen')}
      </section>
      <section className="panel space-y-3 p-4">
        <h2 className="font-display text-xl">{t('settings.boardTheme')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label={t('settings.boardTheme')}>
          {BOARD_THEMES.map((theme) => (
            <button key={theme.id} type="button" aria-pressed={s.boardTheme === theme.id}
              onClick={() => updateSettings({ boardTheme: theme.id })}
              className={`overflow-hidden rounded-lg border-2 text-start transition ${s.boardTheme === theme.id ? 'border-gold shadow-[0_0_14px_rgba(250,204,21,.4)]' : 'border-purple-dark opacity-80 hover:opacity-100'}`}>
              <img src={theme.art} alt="" className="aspect-[4/5] w-full object-cover" />
              <span className="block p-2 text-sm font-bold">{tx(theme.name)}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">{t('settings.account')}</h2>
        {email ? (
          <>
            <p>{t('settings.signedIn')} <bdi>{email}</bdi></p>
            <form onSubmit={changePassword} className="max-w-sm space-y-2">
              <Field label={t('field.newPassword')} name="password" type="password" minLength={8} autoComplete="new-password" />
              <Field label={t('field.confirmNew')} name="confirm" type="password" autoComplete="new-password" />
              <Button type="submit">{t('settings.changePassword')}</Button>
            </form>
            <Button onClick={() => logout().catch((e: Error) => setMsg(e.message))}>{t('settings.logout')}</Button>
          </>
        ) : <p>{t('settings.loginToManage')}</p>}
        <p role="status">{tx(msg)}</p>
      </section>
      <section className="panel space-y-1 p-4"><h2 className="font-display text-xl">{t('settings.privacy')}</h2>
        <p className="text-sm">{t('settings.privacyText')}</p>
        <p><Link className="text-sm underline" to="/privacy">Privacy policy / Confidentialité</Link></p>
        <Button onClick={() => { localStorage.removeItem('notchess.settings.v1'); location.reload() }}>{t('settings.reset')}</Button>
      </section>
    </div>
  )
}
