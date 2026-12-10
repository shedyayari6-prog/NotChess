import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { useAuth } from '../hooks/useAuth'
import { useSettings } from '../hooks/useSettings'
import { type Settings, updateSettings } from '../lib/settings'
import { play } from '../lib/sound'
import { logout, setPassword } from '../services/account'

export function SettingsPage() {
  const s = useSettings()
  const email = useAuth().session?.user.email
  const [msg, setMsg] = useState('')
  const toggle = (key: 'sound' | 'music' | 'showLegalMoves' | 'autoQueen', label: string) => (
    <label className="flex items-center gap-2"><input type="checkbox" checked={s[key]} onChange={(e) => updateSettings({ [key]: e.target.checked })} />{label}</label>
  )
  const slider = (key: 'volume' | 'musicVolume', label: string) => (
    <label className="block">{label}
      <input type="range" min={0} max={1} step={0.05} value={s[key]} className="ml-2 align-middle"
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
      <h1 className="font-display text-3xl text-gold">Settings</h1>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">Sound</h2>
        {toggle('sound', 'Sound effects')}{slider('volume', 'Effects volume')}
        {toggle('music', 'Background music')}{slider('musicVolume', 'Music volume')}
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">Animation</h2>
        <label>Motion{' '}
          <select value={s.motion} onChange={(e) => updateSettings({ motion: e.target.value as Settings['motion'] })} className="input-game p-2">
            <option value="full">Full</option><option value="reduced">Reduced</option><option value="off">Off</option>
          </select>
        </label>
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">Gameplay</h2>
        {toggle('showLegalMoves', 'Show legal move dots')}{toggle('autoQueen', 'Always promote pawns to a Queen')}
      </section>
      <section className="panel space-y-2 p-4"><h2 className="font-display text-xl">Account</h2>
        {email ? (
          <>
            <p>Signed in as {email}</p>
            <form onSubmit={changePassword} className="max-w-sm space-y-2">
              <Field label="New password" name="password" type="password" minLength={8} autoComplete="new-password" />
              <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
              <Button type="submit">Change password</Button>
            </form>
            <Button onClick={() => logout().catch((e: Error) => setMsg(e.message))}>Log out</Button>
          </>
        ) : <p>Log in to manage your account.</p>}
        <p role="status">{msg}</p>
      </section>
      <section className="panel space-y-1 p-4"><h2 className="font-display text-xl">Privacy</h2>
        <p className="text-sm">NotChess stores your email, username, display name, avatar, armies and match records. Nothing is public yet: other players only see your display name inside a match. These preferences stay on this device.</p>
        <Button onClick={() => { localStorage.removeItem('notchess.settings.v1'); location.reload() }}>Reset device preferences</Button>
      </section>
    </div>
  )
}
