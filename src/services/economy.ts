// All economy access. The browser only calls these RPCs; the database decides every balance, reward and ownership.
import { getSupabase } from '../lib/supabase'
import type { Palette, SkinTarget } from '../skins/types'

export type { Palette } from '../skins/types'

export interface Wallet { gold: number; gems: number; fragments: number }
export interface PackType { id: string; name: string; tier: 'free' | 'standard' | 'premium'; price_currency: 'gold' | 'gems' | null; price: number | null; cards: number; sort: number }
export interface Odds { rarity: string; pct: number }
export interface PackReward { piece: string; rarity: string; duplicate: boolean; fragments?: number }
export interface PackResult { openingId: string; pack: string; rewards: PackReward[]; replayed: boolean; wallet: Wallet }
export interface RarityValue { rarity: string; ord: number; dupe_fragments: number; craft_fragments: number; craft_gold: number }
export interface Cosmetic {
  id: string; name: string; description: string; rarity: string; price_currency: 'gold' | 'gems'; price: number
  palette: Palette | null; target_piece: SkinTarget; image_url: string | null
  unlock_method: 'shop' | 'pack' | 'mission' | 'pass' | 'event' | 'grant'; active: boolean
}
export interface Mission {
  id: string; kind: 'daily' | 'weekly' | 'achievement'; metric: string; title: string; target: number
  progress: number; claimed: boolean; gold: number; gems: number; fragments: number
}
export interface Transaction { id: string; type: string; asset: string; amount: number; ref_id: string | null; status: string; created_at: string }
export interface ArcaneOption {
  id: string; name: string; description: string; price_currency: 'fragments' | 'gems' | null
  price: number; daily_limit: number | null; sort: number
}
export interface ArcanePrize {
  id: string; kind: 'piece' | 'cosmetic' | 'collectible' | 'fragments' | 'gems'
  rarity: string; name: string; description: string; reward_id: string | null; amount: number | null
  artwork_url: string | null; weight: number
}
export interface ArcaneReward {
  id: string; kind: ArcanePrize['kind']; rarity: string; name: string; description: string
  rewardId: string | null; amount: number | null; artworkUrl: string | null
  duplicate?: boolean; compensation?: number; compensationCurrency?: 'fragments'
}
export interface ArcaneSpin {
  spinId: string; option: string; reward: ArcaneReward; claimed: boolean; replayed: boolean; wallet: Wallet
}
export interface ArcaneHistory {
  id: string; option_id: string; reward: ArcaneReward; claimed_reward: ArcaneReward | null
  claimed_at: string | null; created_at: string
}
export interface ArcaneCollectible { id: string; name: string; kind: string; rarity: string; description: string }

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

export const loadCosmetics = async () => ok(await sb().from('cosmetics')
  .select('id,name,description,rarity,price_currency,price,palette,target_piece,image_url,unlock_method,active')
  .order('sort')).data as Cosmetic[]
export const loadOwnedCosmetics = async () => (ok(await sb().from('player_cosmetics').select('cosmetic_id')).data as { cosmetic_id: string }[]).map((r) => r.cosmetic_id)
export async function buyCosmetic(id: string) { return num((await rpc<{ wallet: Wallet }>('buy_cosmetic', { p_id: id })).wallet) }
export const equipCosmetic = async (id: string | null, target?: SkinTarget) => {
  await rpc('equip_cosmetic', { p_id: id, p_target: target ?? null })
}
export async function loadEquippedSkins(): Promise<Partial<Record<SkinTarget, string>>> {
  const rows = ok(await sb().from('player_equipped_skins').select('target_piece,cosmetic_id')).data as
    { target_piece: SkinTarget; cosmetic_id: string }[]
  return Object.fromEntries(rows.map((row) => [row.target_piece, row.cosmetic_id]))
}
export const loadEquipped = async (playerId: string) =>
  (ok(await sb().from('profiles').select('equipped_skin').eq('id', playerId).single()).data as { equipped_skin: string | null }).equipped_skin
export const loadTransactions = async () =>
  ok(await sb().from('transactions').select('id,type,asset,amount,ref_id,status,created_at').order('created_at', { ascending: false }).limit(30)).data as Transaction[]

export async function loadArcaneMachine() {
  const [options, prizes] = await Promise.all([
    sb().from('arcane_machine_options').select('id,name,description,price_currency,price,daily_limit,sort').eq('active', true).order('sort'),
    sb().from('arcane_prizes').select('id,kind,rarity,name,description,reward_id,amount,artwork_url,weight').eq('active', true),
  ])
  return {
    options: ok(options).data as ArcaneOption[],
    prizes: ok(prizes).data as ArcanePrize[],
  }
}
export async function loadArcaneDailyUses() {
  return (await rpc<{ option_id: string; uses: number }[]>('arcane_daily_uses'))
    .map((item) => ({ option_id: item.option_id, uses: Number(item.uses) }))
}
export async function loadArcaneHistory() {
  return ok(await sb().from('arcane_spins')
    .select('id,option_id,reward,claimed_reward,claimed_at,created_at')
    .order('created_at', { ascending: false }).limit(30)).data as ArcaneHistory[]
}
export async function loadArcaneCollectibles() {
  const [catalog, owned] = await Promise.all([
    sb().from('arcane_collectibles').select('id,name,kind,rarity,description'),
    sb().from('player_arcane_collectibles').select('collectible_id'),
  ])
  return {
    catalog: ok(catalog).data as ArcaneCollectible[],
    owned: (ok(owned).data as { collectible_id: string }[]).map((item) => item.collectible_id),
  }
}
export async function spinArcaneMachine(option: string, key: string) {
  const r = await rpc<ArcaneSpin>('spin_arcane_machine', { p_option: option, p_key: key })
  return { ...r, wallet: num(r.wallet) }
}
export async function claimArcaneReward(spinId: string) {
  const r = await rpc<{ spinId: string; reward: ArcaneReward; replayed: boolean; wallet: Wallet }>('claim_arcane_reward', { p_spin: spinId })
  return { ...r, wallet: num(r.wallet) }
}
