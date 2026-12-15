import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { CurrencyBar } from '../components/economy/CurrencyBar'

const SCENES: [string, string][] = [
  ['/arcade', 'shop'], ['/shop', 'shop'], ['/collection', 'collection'], ['/armies', 'army_builder'], ['/online', 'matchmaking'],
  ['/play', 'matchmaking'], ['/pass', 'main_menu'], ['/profile', 'profile'], ['/', 'main_menu'],
]
const TABS = [['/', '🏰', 'Home'], ['/online', '⚔️', 'Battle'], ['/collection', '🃏', 'Cards'], ['/arcade', '✨', 'Arcade'], ['/pass', '♟️', 'Pass'], ['/armies', '🛡️', 'Armies']] as const

export function AppLayout({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const path = useLocation().pathname
  const scene = SCENES.find(([p]) => (p === '/' ? path === '/' : path.startsWith(p)))?.[1]
  const tab = (to: string, icon: string, label: string) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
      `flex flex-1 flex-col items-center rounded-xl px-2 py-1 text-xs font-extrabold md:flex-none md:flex-row md:gap-2 md:px-4 md:py-2 md:text-base ${isActive ? 'bg-gold/20 text-gold shadow-[inset_0_-3px_0_#facc15]' : 'opacity-80'}`}>
      <span className="text-2xl md:text-xl">{icon}</span>{label}
    </NavLink>
  )
  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-3 pt-3 pb-24 md:pb-6">
      {scene && (
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <img key={scene} src={`/assets/backgrounds/${scene}_background.png`} alt="" className="size-full scale-110 animate-[page-in_0.6s_ease-out] object-cover opacity-45 blur-[3px]" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1a1233]/70 via-transparent to-[#101014]" />
        </div>
      )}
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <Link to="/" aria-label="NotChess home" className="shrink-0">
          <img src="/assets/logo.png" alt="NotChess" className="h-10 w-auto max-w-[42vw] object-contain" />
        </Link>
        {session && <CurrencyBar />}
        <nav aria-label="Main" className="panel fixed inset-x-2 bottom-2 z-20 flex gap-1 p-1 md:static md:ml-auto md:inset-auto md:rounded-2xl">
          {TABS.map(([to, icon, label]) => tab(to, icon, label))}
          {tab(session ? '/profile' : '/login', '👤', session ? 'Profile' : 'Log in')}
        </nav>
        <NavLink to="/settings" aria-label="Settings" className="ml-auto text-3xl md:ml-0">⚙️</NavLink>
      </header>
      <main>{children}</main>
    </div>
  )
}
