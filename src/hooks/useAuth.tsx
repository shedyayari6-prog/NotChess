import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import { sendWelcome } from '../services/account'

const Context = createContext<{ session: Session | null; loading: boolean }>({ session: null, loading: false })
export const useAuth = () => useContext(Context)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  useEffect(() => {
    if (!isSupabaseConfigured) return
    // Fires for the restored session, sign-in, refresh and expiry (SIGNED_OUT).
    const { data } = getSupabase().auth.onAuthStateChange((event, next) => {
      setSession(next)
      setLoading(false)
      if (next && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setTimeout(sendWelcome)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return <Context.Provider value={{ session, loading }}>{children}</Context.Provider>
}
