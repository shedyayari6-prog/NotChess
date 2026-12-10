// All economy access. The browser only calls these RPCs; the database decides every balance, reward and ownership.
import { getSupabase } from '../lib/supabase'

export interface Wallet { gold: number; gems: number; fragments: number }
export interface PackType { id: string; name: string; tier: 'free' | 'standard' | 'premium'; price_currency: 'gold' | 'gems' | null; price: number | null; cards: number; sort: number }
export interface Odds { rarity: string; pct: number }
export interface PackReward { piece: string; rarity: string; duplicate: boolean; fragments?: number }
export interface PackResult { openingId: string; pack: string; rewards: PackReward[]; replayed: boolean; wallet: Wallet }
export interface RarityValue { rarity: string; ord: number; dupe_fragments: number; craft_fragments: number; craft_gold: number }
export interface Palette { w: { fill: string; stroke: string }; b: { fill: string; stroke: string } }
export interface Cosmetic { id: string; name: string; description: string; rarity: string; price_currency: 'gold' | 'gems'; price: number; palette: Palette }
export interface Mission {
  id: string; kind: 'daily' | 'weekly' | 'achievement'; metric: string; title: string; target: number
  progress: number; claimed: boolean; gold: number; gems: number; fragments: number
}
export interface Transaction { id: string; type: string; asset: string; amount: number; ref_id: string | null; status: string; created_at: string }

const sb = () => getSupabase()
function ok<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message)
  return res
}
const rpc = async <T>(fn: string, args?: Record<string, unknown>) => ok(await sb().rpc(fn, args)).data as T
const num = (w: Wallet): Wallet => ({ gold: Number(w.gold), gems: Number(w.gems), fragments: Number(w.fragments) })

export const loadWallet = async () => num(await rpc<Wallet>('my_wallet'))
export const loadPacks = async () => (ok(await sb().from('pack_types').select('id,name,tier,price_currency,price,cards,sort').eq('active', true).order('sort')).data as PackType[])
export const loadOdds = async (pack: string) => (await rpc<Odds[]>('pack_odds', { p_pack: pack })).map((o) => ({ rarity: o.rarity, pct: Number(o.pct) }))
export const loadRarityValues = async () => ok(await sb().from('rarity_values').select('*').order('ord')).data as RarityValue[]
/** `key` identifies one user intent: resending the same key returns the stored result instead of opening again. */
export async function openPack(pack: string, key: string) {
  const r = await rpc<PackResult>('open_pack', { p_pack: pack, p_key: key })
  return { ...r, wallet: num(r.wallet) }
}
export async function craftPiece(piece: string, currency: 'fragments' | 'gold') {
  const r = await rpc<{ piece: string; wallet: Wallet }>('craft_piece', { p_piece: piece, p_currency: currency })
  return num(r.wallet)
}
export const loadMissions = () => rpc<Mission[]>('my_missions')
export async function claimMission(id: string) { return num((await rpc<{ wallet: Wallet }>('claim_mission', { p_id: id })).wallet) }

export const loadCosmetics = async () => ok(await sb().from('cosmetics').select('id,name,description,rarity,price_currency,price,palette').eq('active', true).order('sort')).data as Cosmetic[]
export const loadOwnedCosmetics = async () => (ok(await sb().from('player_cosmetics').select('cosmetic_id')).data as { cosmetic_id: string }[]).map((r) => r.cosmetic_id)
export async function buyCosmetic(id: string) { return num((await rpc<{ wallet: Wallet }>('buy_cosmetic', { p_id: id })).wallet) }
export const equipCosmetic = async (id: string | null) => { await rpc('equip_cosmetic', { p_id: id }) }
export const loadEquipped = async (playerId: string) =>
  (ok(await sb().from('profiles').select('equipped_skin').eq('id', playerId).single()).data as { equipped_skin: string | null }).equipped_skin
export const loadTransactions = async () =>
  ok(await sb().from('transactions').select('id,type,asset,amount,ref_id,status,created_at').order('created_at', { ascending: false }).limit(30)).data as Transaction[]
