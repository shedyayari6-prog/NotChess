import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { CATALOG } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { loadProfile, saveProfile, type Profile, type Stats } from '../services/account'

export function ProfilePage() {
  const user = useAuth().session!.user
  const { t, tx, date } = useI18n()
  const [data, setData] = useState<{ profile: Profile; stats: Stats }>()
  const [message, setMessage] = useState('')

  useEffect(() => { loadProfile(user.id).then(setData, (e: Error) => setMessage(e.message)) }, [user.id])
  if (!data) return <p role="status">{message ? tx(message) : t('profile.loading')}</p>
  const { profile, stats } = data

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    try {
      await saveProfile(user.id, {
        username: String(f.get('username')).toLowerCase(),
        display_name: String(f.get('display_name')).trim(),
        avatar_url: String(f.get('avatar_url') ?? '') || null,
      })
      setData(await loadProfile(user.id))
      setMessage('Changes saved.')
    } catch (e) { setMessage((e as Error).message) }
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-xl space-y-3">
      <h1 className="font-display text-3xl text-gold">{profile.display_name}</h1>
      <p><bdi>{user.email}</bdi>, {t('profile.joined', { date: date(profile.created_at) })}</p>
      <p>{t('profile.level', { level: profile.level, xp: profile.experience })}</p>
      <Link to="/stats" className="text-gold underline">{t('profile.statsLink')}</Link>
      <p>{t('profile.matches', { total: stats.wins + stats.losses + stats.draws, wins: stats.wins, losses: stats.losses, draws: stats.draws })}</p>
      <Field label={t('field.username')} name="username" dir="ltr" defaultValue={profile.username} pattern="[A-Za-z0-9_]{3,20}" />
      <Field label={t('field.displayName')} name="display_name" defaultValue={profile.display_name} maxLength={40} />
      <fieldset className="flex flex-wrap gap-2">
        <legend>{t('profile.avatar')}</legend>
        {CATALOG.filter((p) => p.isSpecial).map((p) => (
          <label key={p.id} className="cursor-pointer">
            <input type="radio" name="avatar_url" value={p.art} defaultChecked={profile.avatar_url === p.art} className="peer sr-only" aria-label={tx(p.name)} />
            <img src={p.art} alt="" className="size-16 rounded-full border-2 border-transparent object-cover peer-checked:border-gold peer-focus-visible:outline-2" />
          </label>
        ))}
      </fieldset>
      <Button type="submit" variant="gold">{t('profile.save')}</Button>
      <p role="status">{tx(message)}</p>
    </form>
  )
}
