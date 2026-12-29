import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { loadProfile, type Profile } from '../services/account'

const online = Boolean(import.meta.env.VITE_MULTIPLAYER_URL)
// [artwork file, English name]
const pieces = [['teleporter', 'Teleporter'], ['guardian', 'Guardian'], ['dragon', 'Dragon'], ['phoenix', 'Phoenix'], ['wizard', 'Wizard'], ['ice_mage', 'Ice Mage'], ['Sacrificateur', 'Dark Rook']] as const
const TILES = [
  ['/collection', '🃏', 'tile.collection'], ['/armies', '🛡️', 'tile.armies'], ['/arcade', '✨', 'tile.arcade'], ['/play', '♟️', 'tile.play'], ['/settings', '⚙️', 'tile.settings'],
  ['/puzzles', '🧩', 'tile.puzzles'], ['/shop', '🛒', 'tile.shop'], ['/missions', '📜', 'tile.missions'], ['/leaderboard', '🏆', 'tile.leaderboard'],
] as const

export function HomePage() {
  const { session } = useAuth()
  const { t, tx } = useI18n()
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
          {profile && <span className="absolute -end-0 -bottom-0 rounded-full bg-gold px-1.5 text-xs font-extrabold text-[#3b2300]" aria-label={t('home.levelAria', { level: profile.level })}>{profile.level}</span>}
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-lg">{profile?.display_name ?? t('home.guest')}</strong>
          <span className="text-sm opacity-80">{profile ? t('home.levelXp', { level: profile.level, xp: profile.experience }) : t('home.loginPrompt')}</span>
        </div>
        {!session && <Link to="/login" className="btn-game">{t('nav.login')}</Link>}
      </section>

      <section className="grid place-items-center gap-4 py-4 text-center">
        <img src="/assets/logo.png" alt="NotChess" className="float w-72 max-w-[80%] rounded-3xl shadow-[0_0_40px_rgba(147,51,234,.7)]" />
        <Link to={play} className="btn-game btn-gold btn-play">{t('home.play')}</Link>
        <div className="panel w-full max-w-sm space-y-3 p-5">
          <span className="float block text-5xl" aria-hidden="true">📱</span>
          <h2 className="font-display text-2xl text-gold">NotChess for Android</h2>
          <p className="text-sm opacity-80">Take the battle with you.</p>
          <a href="https://github.com/shedyayari6-prog/NotChess/releases/latest/download/NotChess.apk" className="btn-game btn-gold block text-lg">⬇ Download APK · 91 MB</a>
          <p className="text-xs opacity-70">Android only. Your phone may ask you to allow installs from your browser.</p>
        </div>
        <div className="grid w-full max-w-sm grid-cols-2 gap-3">
          <Link to={play} className="btn-game text-center">{t('mode.casual')}</Link>
          <Link to={play} className="btn-game text-center">{t('mode.ranked')}</Link>
          <Link to="/three" className="btn-game col-span-2 text-center">🔺 {t('home.threePlayer')}</Link>
          {session && online && <Link to="/rooms" className="btn-game col-span-2 text-center">🌐 {t('home.rooms')}</Link>}
        </div>
      </section>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TILES.map(([to, icon, label]) => (
          <li key={to}><Link to={to} className="panel tile"><span className="icon">{icon}</span>{t(label)}</Link></li>
        ))}
      </ul>
      <section className="text-center">
        <p className="font-display text-2xl text-gold">{t('home.tagline')}</p>
        <ul className="mt-4 grid grid-cols-3 gap-3 md:grid-cols-6">
          {pieces.map(([id, name]) => (
            <li key={id} className="rounded-lg border border-purple-dark bg-surface p-2">
              <img src={`/assets/pieces/special/mvp/${id}.png`} alt="" className="mx-auto h-32 object-contain" />
              <span>{tx(name)}</span>
            </li>
          ))}
        </ul>
      </section>
      <footer className="border-t border-purple-dark pt-4 text-center">
        <Link to="/privacy" className="inline-block p-2 text-lg text-gold underline">Privacy policy / Confidentialité</Link>
      </footer>
    </div>
  )
}
