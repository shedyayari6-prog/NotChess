// Armies for the three-player board. The 16 slots are the same as in the two-player game
// (slots 0–7 the back rank, 8–15 the pawns, as seen from the player's own side).
import { PIECES } from '../engine/pieces'
import { homeSquare, PLAYERS } from './geometry'
import type { Kind, Player, Setup, Square } from './types'

export const slotSquare3 = (color: Player, pos: number): Square => homeSquare(color, pos % 8, pos < 8 ? 0 : 1)

export function armiesToSetup3(armies: Partial<Record<Player, string[]>>, players?: Player[]): Setup {
  const specials: Record<Square, Kind> = {}
  for (const color of PLAYERS) armies[color]?.forEach((id, pos) => { if (id in PIECES) specials[slotSquare3(color, pos)] = id as Kind })
  return players ? { specials, players } : { specials }
}
