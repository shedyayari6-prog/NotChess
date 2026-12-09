import { getSupabase } from '../lib/supabase'

export interface Profile {
  id: string; username: string; display_name: string; avatar_url: string | null
  level: number; experience: number; created_at: string
}
export interface Stats { wins: number; losses: number; draws: number }
export interface Owned { piece_id: string; quantity: number; acquired_at: string; acquisition_source: string }

const auth = () => getSupabase().auth
const link = (path: string) => window.location.origin + path
function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message)
  return res
}

export async function register(email: string, password: string, username: string) {
  const free = check(await getSupabase().rpc('username_available', { name: username }))
  if (!free.data) throw new Error('That username is taken.')
  check(await auth().signUp({ email, password, options: { data: { username }, emailRedirectTo: link('/profile') } }))
}
export const login = async (email: string, password: string) => { check(await auth().signInWithPassword({ email, password })) }
export const logout = async () => { check(await auth().signOut()) }
export const requestReset = async (email: string) => { check(await auth().resetPasswordForEmail(email, { redirectTo: link('/reset-password') })) }
export const setPassword = async (password: string) => { check(await auth().updateUser({ password })) }

export async function loadProfile(id: string) {
  const [profile, stats] = await Promise.all([
    getSupabase().from('profiles').select('id,username,display_name,avatar_url,level,experience,created_at').eq('id', id).single(),
    getSupabase().from('player_stats').select('wins,losses,draws').eq('player_id', id).single(),
  ])
  return { profile: check(profile).data as Profile, stats: check(stats).data as Stats }
}
export async function saveProfile(id: string, changes: Pick<Profile, 'username' | 'display_name' | 'avatar_url'>) {
  const { error } = await getSupabase().from('profiles').update(changes).eq('id', id)
  if (error) throw new Error(error.code === '23505' ? 'That username is taken.' : error.message)
}
export async function loadCollection(id: string) {
  return check(await getSupabase().from('player_pieces').select('piece_id,quantity,acquired_at,acquisition_source').eq('player_id', id)).data as Owned[]
}
/** Safe to call on every sign-in: the server sends at most once. */
export const sendWelcome = () => getSupabase().functions.invoke('send-welcome').catch(() => undefined)
