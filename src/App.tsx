import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './hooks/useAuth'
import { AppLayout } from './layouts/AppLayout'
import { isSupabaseConfigured } from './lib/supabase'
import { AuthPage } from './pages/AuthPage'
import { GamePage } from './pages/GamePage'
import { HomePage } from './pages/HomePage'

const page = <T extends string>(load: () => Promise<Record<T, React.ComponentType>>, name: T) => lazy(() => load().then((m) => ({ default: m[name] })))
const ArmiesPage = page(() => import('./pages/ArmiesPage'), 'ArmiesPage')
const ArmyBuilderPage = page(() => import('./pages/ArmyBuilderPage'), 'ArmyBuilderPage')
const ArcaneMachinePage = page(() => import('./pages/ArcaneMachinePage'), 'ArcaneMachinePage')
const CollectionPage = page(() => import('./pages/CollectionPage'), 'CollectionPage')
const LeaderboardPage = page(() => import('./pages/LeaderboardPage'), 'LeaderboardPage')
const MissionsPage = page(() => import('./pages/MissionsPage'), 'MissionsPage')
const NotPawnPassPage = page(() => import('./pages/NotPawnPassPage'), 'NotPawnPassPage')
const FourPage = page(() => import('./pages/FourPage'), 'FourPage')
const OnlinePage = page(() => import('./pages/OnlinePage'), 'OnlinePage')
const PrivacyPage = page(() => import('./pages/PrivacyPage'), 'PrivacyPage')
const ProfilePage = page(() => import('./pages/ProfilePage'), 'ProfilePage')
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage')
const ShopPage = page(() => import('./pages/ShopPage'), 'ShopPage')
const MultiplayerRoomPage = page(() => import('./pages/MultiplayerRoomPage'), 'MultiplayerRoomPage')
const StatsPage = page(() => import('./pages/StatsPage'), 'StatsPage')
const ThreePlayerPage = page(() => import('./pages/ThreePlayerPage'), 'ThreePlayerPage')
const PuzzlesPage = page(() => import('./pages/PuzzlesPage'), 'PuzzlesPage')
const PuzzlePage = page(() => import('./pages/PuzzlePage'), 'PuzzlePage')

function Account({ children, guarded }: { children: ReactNode; guarded?: boolean }) {
  const { session, loading } = useAuth()
  if (!isSupabaseConfigured) return <p role="alert">Accounts are not set up yet. Add the Supabase values to .env.local.</p>
  if (guarded && loading) return <p role="status">Loading…</p>
  if (guarded && !session) return <Navigate to="/login" replace />
  return children
}

export function App() {
  const home = useLocation().pathname === '/play'
  return (
    <AppLayout>
      {/* Stays mounted so visiting another page does not lose the local game. */}
      <div hidden={!home}><GamePage /></div>
      <Suspense fallback={<p role="status" className="animate-pulse">Loading…</p>}>
      <div key={useLocation().pathname} className="animate-[page-in_0.2s_ease-out]">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/play" element={null} />
        <Route path="/login" element={<Account><AuthPage key="login" mode="login" /></Account>} />
        <Route path="/register" element={<Account><AuthPage key="register" mode="register" /></Account>} />
        <Route path="/forgot-password" element={<Account><AuthPage key="forgot" mode="forgot" /></Account>} />
        <Route path="/reset-password" element={<Account><AuthPage key="reset" mode="reset" /></Account>} />
        <Route path="/profile" element={<Account guarded><ProfilePage /></Account>} />
        <Route path="/stats" element={<Account guarded><StatsPage /></Account>} />
        <Route path="/collection" element={<Account guarded><CollectionPage /></Account>} />
        <Route path="/shop" element={<Account guarded><ShopPage /></Account>} />
        <Route path="/arcade" element={<Account guarded><ArcaneMachinePage /></Account>} />
        <Route path="/missions" element={<Account guarded><MissionsPage /></Account>} />
        <Route path="/pass" element={<Account guarded><NotPawnPassPage /></Account>} />
        <Route path="/leaderboard" element={<Account guarded><LeaderboardPage /></Account>} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/rooms" element={<Account guarded><MultiplayerRoomPage /></Account>} />
        <Route path="/three" element={<ThreePlayerPage />} />
        <Route path="/puzzles" element={<PuzzlesPage />} />
        <Route path="/puzzles/:piece" element={<PuzzlePage />} />
        <Route path="/four" element={<FourPage />} />
        <Route path="/online" element={<Account guarded><OnlinePage /></Account>} />
        <Route path="/armies" element={<Account guarded><ArmiesPage /></Account>} />
        <Route path="/armies/new" element={<Account guarded><ArmyBuilderPage key="new" /></Account>} />
        <Route path="/armies/:id" element={<Account guarded><ArmyBuilderPage /></Account>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </div>
      </Suspense>
    </AppLayout>
  )
}
