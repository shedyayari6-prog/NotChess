import { getSupabase } from '../lib/supabase'
import type { Wallet } from './economy'

export interface PassReward {
  id: string
  level: number
  track: 'free' | 'elite'
  type: 'gold' | 'gems' | 'fragments' | 'collectible' | 'cosmetic'
  amount: number | null
  rewardId: string | null
  artworkUrl: string | null
  name: string
  description: string
  claimed: boolean
  available: boolean
}
export interface PassLevel { level: number; free: PassReward | null; elite: PassReward | null }
export interface PassSeason {
  id: string
  name: string
  startsAt: string
  endsAt: string
  levelCount: number
  xpPerLevel: number
  elitePrice: number
  bannerUrl: string | null
  passTitle: string
  tagline: string
  theme: PassTheme
}
export interface PassTheme {
  background: string
  surface: string
  accent: string
  secondary: string
  text: string
  free: string
  elite: string
  headerLabel: string
  eliteLabel: string
  freeLabel: string
  finalLabel: string
  emblem: string
  claimLabel: string
  claimAllLabel: string
  claimedLabel: string
  availableLabel: string
  lockedLabel: string
  lockedLevelText: string
  lockedEliteText: string
  expiredEliteText: string
}
export interface PassState {
  season: PassSeason
  xpTotal: number
  level: number
  xpIntoLevel: number
  xpForNext: number
  requiredXp: number
  eliteUnlocked: boolean
  rewards: PassLevel[]
}
export interface PassData { current: PassState | null; previous: PassState[] }
export interface PassRewardResult { level: number; track: 'free' | 'elite'; name: string; type: PassReward['type']; amount: number | null; rewardId: string | null; replayed: boolean }
export interface PassOperation { wallet: Wallet; reward?: PassRewardResult; rewards?: PassRewardResult[]; replayed?: boolean }

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
const walletNumbers = (wallet: Wallet): Wallet => ({
  gold: Number(wallet.gold), gems: Number(wallet.gems), fragments: Number(wallet.fragments),
})

export async function loadNotPawnPass(): Promise<PassData> {
  const data = await rpc<PassData>('my_notpawn_pass')
  const normalize = (pass: PassState | null) => pass && ({
    ...pass,
    season: {
      ...pass.season,
      passTitle: pass.season.passTitle || 'NotPawn Pass',
      tagline: pass.season.tagline || 'NotChess seasonal rewards',
      theme: normalizeTheme(pass.season.theme),
    },
    xpTotal: Number(pass.xpTotal),
    xpIntoLevel: Number(pass.xpIntoLevel),
    xpForNext: Number(pass.xpForNext),
    requiredXp: Number(pass.requiredXp),
  })
  return { current: normalize(data.current), previous: data.previous.map((pass) => normalize(pass)!) }
}

const DEFAULT_THEME: PassTheme = {
  background: '#101014', surface: '#21172f', accent: '#facc15', secondary: '#a855f7',
  text: '#f8fafc', free: '#cbd5e1', elite: '#fde68a', headerLabel: 'NotChess seasonal rewards',
  eliteLabel: 'Elite', freeLabel: 'Free', finalLabel: 'Final Reward', emblem: '♟',
  claimLabel: 'Claim', claimAllLabel: 'Claim All Available', claimedLabel: 'Claimed',
  availableLabel: 'Available', lockedLabel: 'Locked', lockedLevelText: 'Reach level {level}',
  lockedEliteText: 'Unlock {elite} Pass', expiredEliteText: '{elite} was not unlocked this season',
}
function normalizeTheme(theme?: PassTheme): PassTheme {
  const color = (value: string | undefined, fallback: string) =>
    value && /^#[\da-f]{6}$/i.test(value) ? value : fallback
  return {
    background: color(theme?.background, DEFAULT_THEME.background),
    surface: color(theme?.surface, DEFAULT_THEME.surface),
    accent: color(theme?.accent, DEFAULT_THEME.accent),
    secondary: color(theme?.secondary, DEFAULT_THEME.secondary),
    text: color(theme?.text, DEFAULT_THEME.text),
    free: color(theme?.free, DEFAULT_THEME.free),
    elite: color(theme?.elite, DEFAULT_THEME.elite),
    headerLabel: theme?.headerLabel || DEFAULT_THEME.headerLabel,
    eliteLabel: theme?.eliteLabel || DEFAULT_THEME.eliteLabel,
    freeLabel: theme?.freeLabel || DEFAULT_THEME.freeLabel,
    finalLabel: theme?.finalLabel || DEFAULT_THEME.finalLabel,
    emblem: theme?.emblem || DEFAULT_THEME.emblem,
    claimLabel: theme?.claimLabel || DEFAULT_THEME.claimLabel,
    claimAllLabel: theme?.claimAllLabel || DEFAULT_THEME.claimAllLabel,
    claimedLabel: theme?.claimedLabel || DEFAULT_THEME.claimedLabel,
    availableLabel: theme?.availableLabel || DEFAULT_THEME.availableLabel,
    lockedLabel: theme?.lockedLabel || DEFAULT_THEME.lockedLabel,
    lockedLevelText: theme?.lockedLevelText || DEFAULT_THEME.lockedLevelText,
    lockedEliteText: theme?.lockedEliteText || DEFAULT_THEME.lockedEliteText,
    expiredEliteText: theme?.expiredEliteText || DEFAULT_THEME.expiredEliteText,
  }
}
export async function buyNotPawnElite(seasonId: string) {
  const result = await rpc<{ wallet: Wallet; replayed: boolean }>('buy_notpawn_elite', { p_season: seasonId })
  return { ...result, wallet: walletNumbers(result.wallet) }
}
export async function claimNotPawnReward(seasonId: string, level: number, track: 'free' | 'elite') {
  const result = await rpc<{ wallet: Wallet; reward: PassRewardResult }>('claim_notpawn_reward', {
    p_season: seasonId, p_level: level, p_track: track,
  })
  return { ...result, wallet: walletNumbers(result.wallet) }
}
export async function claimAllNotPawnRewards(seasonId: string) {
  const result = await rpc<{ wallet: Wallet; rewards: PassRewardResult[] }>('claim_notpawn_rewards', { p_season: seasonId })
  return { ...result, wallet: walletNumbers(result.wallet) }
}
