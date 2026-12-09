import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(url && key)

let client: SupabaseClient | undefined

/** Lazy, so the app starts before credentials exist. Call from src/services only. */
export function getSupabase(): SupabaseClient {
  if (!url || !key) {
    throw new Error('Supabase is not configured. Set the VITE_SUPABASE_* values in .env.local.')
  }
  return (client ??= createClient(url, key))
}
