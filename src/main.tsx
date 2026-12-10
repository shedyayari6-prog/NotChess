import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { AuthProvider } from './hooks/useAuth'
import { EconomyProvider } from './hooks/useEconomy'
import { ErrorBoundary } from './components/ErrorBoundary'
import { getSettings, updateSettings } from './lib/settings'
import { syncMusic } from './lib/sound'
import './styles/index.css'

updateSettings({})
addEventListener('pointerdown', () => getSettings().music && syncMusic(), { once: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <EconomyProvider>
            <App />
          </EconomyProvider>
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
)
