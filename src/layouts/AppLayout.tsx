import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { CurrencyBar } from '../components/economy/CurrencyBar'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { useI18n } from '../i18n'

const SCENES: [string, string][] = [
  ['/arcade', 'shop'], ['/shop', 'shop'], ['/collection', 'collection'], ['/armies', 'army_builder'], ['/online', 'matchmaking'],
  ['/play', 'matchmaking'], ['/three', 'matchmaking'], ['/rooms', 'matchmaking'], ['/pass', 'main_menu'], ['/profile', 'profile'], ['/', 'main_menu'],
]
const TABS = [['/', '🏰', 'nav.home'], ['/online', '⚔️', 'nav.battle'], ['/collection', '🃏', 'nav.cards'], ['/arcade', '✨', 'nav.arcade'], ['/pass', '♟️', 'nav.pass'], ['/armies', '🛡️', 'nav.armies']] as const

export function AppLayout({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { t } = useI18n()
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
        <Link to="/" aria-label={t('nav.homeAria')} className="shrink-0">
          <img src="/assets/logo.png" alt="NotChess" className="h-10 w-auto max-w-[42vw] object-contain" />
        </Link>
        {session && <CurrencyBar />}
        <nav aria-label={t('nav.main')} className="panel fixed inset-x-2 bottom-2 z-20 flex gap-1 p-1 md:static md:ms-auto md:inset-auto md:rounded-2xl">
          {TABS.map(([to, icon, label]) => tab(to, icon, t(label)))}
          {tab(session ? '/profile' : '/login', '👤', session ? t('nav.profile') : t('nav.login'))}
        </nav>
        <div className="ms-auto flex items-center gap-2 md:ms-0">
          <LanguageSwitcher />
          <NavLink to="/settings" aria-label={t('nav.settings')} className="text-3xl">⚙️</NavLink>
        </div>
      </header>
      <main>{children}</main>
    </div>
  )
}
