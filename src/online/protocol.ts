import type { Action, Color, Result, Setup } from '../engine/types'
import type { EquippedVisuals } from '../skins/types'

export type Mode = 'casual' | 'ranked' | 'friend'
export const TIME_CONTROLS = { '5+3': [300_000, 3_000], '10+5': [600_000, 5_000], '15+10': [900_000, 10_000] } as const
export type TimeControl = keyof typeof TIME_CONTROLS

export type ClientMessage =
  | { t: 'auth'; token: string }
  | { t: 'queue'; mode: 'casual' | 'ranked'; classic: boolean; tc: TimeControl; armyId?: string }
  | { t: 'cancel' }
  | { t: 'room.create'; classic: boolean; tc: TimeControl; armyId?: string }
  | { t: 'room.join'; code: string; armyId?: string }
  | { t: 'move'; ply: number; action: Action } // ply = number of actions the client has seen
  | { t: 'resign' } | { t: 'draw.offer' } | { t: 'draw.accept' } | { t: 'draw.decline' } | { t: 'claim' }

export interface MatchView {
  id: string; mode: Mode; classic: boolean; tc: TimeControl; you: Color; setup: Setup; actions: Action[]
  players: { color: Color; name: string; army: string[]; online: boolean; visuals: EquippedVisuals }[]
  clock: { w: number; b: number; running?: Color; now: number } // remaining ms at server time `now`
  result?: Result; drawOffer?: Color
}
export type ServerMessage =
  | { t: 'ready' } | { t: 'queued' } | { t: 'cancelled' } | { t: 'room'; code: string }
  | { t: 'state'; match: MatchView } | { t: 'error'; code: string; message: string }
