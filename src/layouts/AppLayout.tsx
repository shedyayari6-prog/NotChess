import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { useAuth } from '../hooks/useAuth'
import { logout } from '../services/account'

export function AppLayout({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const link = (to: string, label: string) => <NavLink to={to} className={({ isActive }) => (isActive ? 'text-gold underline' : '')}>{label}</NavLink>
  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 py-3">
      <nav className="mb-4 flex flex-wrap gap-4 font-bold">
        {link('/', 'Play')}
        {link('/collection', 'Collection')}
        {link('/settings', 'Settings')}
        {session ? (
          <>
            {link('/online', 'Online')}
            {link('/armies', 'Armies')}
            {link('/profile', 'Profile')}
            <button type="button" className="ml-auto cursor-pointer" onClick={() => logout().catch((e: Error) => alert(e.message))}>Log out</button>
          </>
        ) : <span className="ml-auto">{link('/login', 'Log in')}</span>}
      </nav>
      <main>{children}</main>
    </div>
  )
}
