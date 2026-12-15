import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { loadProfile, type Profile } from '../services/account'

const online = Boolean(import.meta.env.VITE_MULTIPLAYER_URL)
const pieces = ['teleporter', 'guardian', 'dragon', 'phoenix', 'wizard', 'ice_mage', 'Sacrificateur']
const TILES = [
  ['/collection', '🃏', 'Collection'], ['/armies', '🛡️', 'Army Builder'], ['/arcade', '✨', 'Arcane Machine'], ['/play', '♟️', 'Pass & Play'], ['/settings', '⚙️', 'Settings'],
  ['/shop', '🛒', 'Shop'], ['/missions', '📜', 'Missions'], ['/leaderboard', '🏆', 'Leaderboard'],
] as const

export function HomePage() {
  const { session } = useAuth()
  const [profile, setProfile] = useState<Profile>()
  useEffect(() => {
    if (session) loadProfile(session.user.id).then((d) => setProfile(d.profile), () => undefined)
    else setProfile(undefined)
  }, [session])
  const play = session && online ? '/online' : '/play'

  return (
    <div className="space-y-5">
      <section className="panel flex items-center gap-3 p-3">
        <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-gold bg-purple-dark text-2xl font-extrabold">
          {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : (profile?.display_name[0] ?? '♟').toUpperCase()}
          {profile && <span className="absolute -right-0 -bottom-0 rounded-full bg-gold px-1.5 text-xs font-extrabold text-[#3b2300]" aria-label={`Level ${profile.level}`}>{profile.level}</span>}
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-lg">{profile?.display_name ?? 'Guest'}</strong>
          <span className="text-sm opacity-80">{profile ? `Level ${profile.level} · ${profile.experience} XP` : 'Log in to play online and save armies'}</span>
        </div>
        {!session && <Link to="/login" className="btn-game">Log in</Link>}
      </section>

      <section className="grid place-items-center gap-4 py-4 text-center">
        <img src="/assets/logo.png" alt="NotChess" className="float w-72 max-w-[80%] rounded-3xl shadow-[0_0_40px_rgba(147,51,234,.7)]" />
        <Link to={play} className="btn-game btn-gold btn-play">PLAY</Link>
        <div className="grid w-full max-w-sm grid-cols-2 gap-3">
          <Link to={play} className="btn-game text-center">Casual Clash</Link>
          <Link to={play} className="btn-game text-center">Ranked Clash</Link>
        </div>
      </section>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TILES.map(([to, icon, label]) => (
          <li key={to}><Link to={to} className="panel tile"><span className="icon">{icon}</span>{label}</Link></li>
        ))}
      </ul>
      <section className="text-center">
        <p className="font-display text-2xl text-gold">Chess with pieces that break the rules.</p>
        <ul className="mt-4 grid grid-cols-3 gap-3 md:grid-cols-6">
          {pieces.map((id) => (
            <li key={id} className="rounded-lg border border-purple-dark bg-surface p-2">
              <img src={`/assets/pieces/special/mvp/${id}.png`} alt="" className="mx-auto h-32 object-contain" />
              <span className="capitalize">{id === 'Sacrificateur' ? 'Sacreficer' : id.replace('_', ' ')}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
