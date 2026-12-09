import { getSupabase } from '../lib/supabase'

export interface Army { id: string; name: string; is_default: boolean; updated_at: string; slots: string[] }
type Row = Omit<Army, 'slots'> & { army_slots: { slot_position: number; piece_id: string }[] }

const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }
const toArmy = ({ army_slots, ...a }: Row): Army => {
  const slots = Array<string>(16)
  for (const s of army_slots) slots[s.slot_position] = s.piece_id
  return { ...a, slots }
}
const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await getSupabase().rpc(fn, args)
  fail(error)
  return data as string
}

export async function listArmies() {
  const { data, error } = await getSupabase().from('armies')
    .select('id,name,is_default,updated_at,army_slots(slot_position,piece_id)').order('updated_at', { ascending: false })
  fail(error)
  return (data as Row[]).map(toArmy)
}
export const saveArmy = (id: string | undefined, name: string, slots: string[]) => rpc('save_army', { p_id: id ?? null, p_name: name, p_slots: slots })
export const duplicateArmy = (id: string) => rpc('duplicate_army', { p_id: id })
export const setDefaultArmy = (id: string) => rpc('set_default_army', { p_id: id })
export const deleteArmy = (id: string) => rpc('delete_army', { p_id: id })
