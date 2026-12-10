// Read-only competitive data plus claim and registration RPCs. Ratings, results and brackets are computed in the database.
import { getSupabase } from '../lib/supabase'
import type { Wallet } from './economy'

export interface RankInfo { tier: string; division: string | null; min: number; next: number | null; nextName: string | null }
export interface Competitive {
  rating: number; peak: number; seasonRating: number; rank: RankInfo
  season: { id: number; name: string; endsAt: string }
  stats: { total: number; wins: number; losses: number; draws: number }
  recent: ('win' | 'loss' | 'draw')[]; recentDelta: number
}
export interface BoardRow { pos: number; player_id: string; username: string; display_name: string; rating: number; wins: number; tier: string; division: string | null }
export interface Position { pos: number; rating: number; wins: number; total: number }
export interface HistoryRow { matchId: string; result: 'win' | 'loss' | 'draw'; delta: number; rating: number; at: string; opponent: string; opponentRating: number; tc: string; reason: string }
export interface SeasonResult {
  id: number; name: string; endedAt: string; rank: number | null; rating: number; games: number; claimed: boolean; claimable: boolean
  reward: { gold: number; gems: number; fragments: number; piece_id: string | null; cosmetic_id: string | null } | null
}
export interface TournamentSummary { id: string; name: string; status: string; maxPlayers: number; tc: string; startsAt: string; players: number; registered: boolean; prizeGold: number; prizeGems: number; winner: string | null }
export interface BracketMatch { id: string; round: number; slot: number; status: 'pending' | 'ready' | 'active' | 'done'; w: { id: string; name: string } | null; b: { id: string; name: string } | null; winner: string | null }
export interface TournamentView extends Omit<TournamentSummary, 'players' | 'winner'> { players: { id: string; name: string; seed: number | null }[]; matches: BracketMatch[] }

async function rpc<T>(fn: string, args?: Record<string, unknown>) {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
export const rankName = (r: Pick<RankInfo, 'tier' | 'division'>) => (r.division ? `${r.tier} ${r.division}` : r.tier)
/** Progress through the current rank step, 0 to 1. The top rank has no next step. */
export const rankProgress = (rating: number, r: RankInfo) => (r.next == null ? 1 : Math.max(0, Math.min(1, (rating - r.min) / (r.next - r.min))))

export const loadCompetitive = () => rpc<Competitive>('my_competitive')
export const loadBoard = (scope: 'global' | 'season', offset: number, limit = 20) => rpc<BoardRow[]>('leaderboard', { p_scope: scope, p_limit: limit, p_offset: offset })
export const loadPosition = (scope: 'global' | 'season') => rpc<Position | null>('my_position', { p_scope: scope })
export const loadHistory = (offset: number, limit = 10) => rpc<HistoryRow[]>('my_match_history', { p_limit: limit, p_offset: offset })
export const loadSeasons = () => rpc<SeasonResult[]>('my_seasons')
export async function claimSeason(id: number) { return (await rpc<{ wallet: Wallet }>('claim_season_reward', { p_season: id })).wallet }
export const loadTournaments = () => rpc<TournamentSummary[]>('list_tournaments')
export const loadTournament = (id: string) => rpc<TournamentView>('tournament_view', { p_id: id })
export const registerTournament = (id: string) => rpc<TournamentView>('register_tournament', { p_id: id })
export const unregisterTournament = (id: string) => rpc<TournamentView>('unregister_tournament', { p_id: id })
export const loadSeasonTiers = async () =>
  ((await getSupabase().from('season_reward_tiers').select('*').order('min_rank')).data ?? []) as { min_rank: number; max_rank: number; gold: number; gems: number; fragments: number; piece_id: string | null; cosmetic_id: string | null }[]
