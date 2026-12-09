import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './hooks/useAuth'
import { AppLayout } from './layouts/AppLayout'
import { isSupabaseConfigured } from './lib/supabase'
import { ArmiesPage } from './pages/ArmiesPage'
import { ArmyBuilderPage } from './pages/ArmyBuilderPage'
import { AuthPage } from './pages/AuthPage'
import { CollectionPage } from './pages/CollectionPage'
import { GamePage } from './pages/GamePage'
import { OnlinePage } from './pages/OnlinePage'
import { ProfilePage } from './pages/ProfilePage'

function Account({ children, guarded }: { children: ReactNode; guarded?: boolean }) {
  const { session, loading } = useAuth()
  if (!isSupabaseConfigured) return <p role="alert">Accounts are not set up yet. Add the Supabase values to .env.local.</p>
  if (guarded && loading) return <p role="status">Loading…</p>
  if (guarded && !session) return <Navigate to="/login" replace />
  return children
}

export function App() {
  const home = useLocation().pathname === '/'
  return (
    <AppLayout>
      {/* Stays mounted so visiting another page does not lose the local game. */}
      <div hidden={!home}><GamePage /></div>
      <Routes>
        <Route path="/" element={null} />
        <Route path="/login" element={<Account><AuthPage key="login" mode="login" /></Account>} />
        <Route path="/register" element={<Account><AuthPage key="register" mode="register" /></Account>} />
        <Route path="/forgot-password" element={<Account><AuthPage key="forgot" mode="forgot" /></Account>} />
        <Route path="/reset-password" element={<Account><AuthPage key="reset" mode="reset" /></Account>} />
        <Route path="/profile" element={<Account guarded><ProfilePage /></Account>} />
        <Route path="/collection" element={<Account guarded><CollectionPage /></Account>} />
        <Route path="/online" element={<Account guarded><OnlinePage /></Account>} />
        <Route path="/armies" element={<Account guarded><ArmiesPage /></Account>} />
        <Route path="/armies/new" element={<Account guarded><ArmyBuilderPage key="new" /></Account>} />
        <Route path="/armies/:id" element={<Account guarded><ArmyBuilderPage /></Account>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  )
}
