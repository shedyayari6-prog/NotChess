// Three-player contract. Piece kinds and promotion choices are shared with the two-player engine.
import type { Kind, PieceType, Promotion } from '../engine/types'

export type { Kind, PieceType, Promotion }
export type Player = 'r' | 'b' | 'y' | 'g' // red (bottom), blue (left), yellow (top), green (right). Turn order: r, b, y, g.
export type Square = string // 'a1'..'n14'
export interface Piece { id: string; type: PieceType; color: Player; square: Square; special?: Kind; home?: Square; reborn?: boolean; hidden?: boolean }
export interface Move { from: Square; to: Square; promotion?: Promotion; picks?: undefined }
export interface Ability { from: Square; picks: Square[] }
export interface StoneWallAction extends Move { rook: Square; stoneWall: true }
export interface ResignAction { resign: true; player?: Player } // player defaults to the side to move
export type Action = Move | Ability | StoneWallAction | ResignAction
export interface Effect {
  id: string; pieceId: string; type: 'cooldown' | 'frozen' | 'resurrect' | 'shadowEscape' | 'iceTrail' | 'stoneWall'; owner: Player
  created: number; turns: number; expires: 'turnStart' | 'turnEnd'; piece?: Piece; squares?: Square[]
}
export interface PieceSpec { color: Player; type: PieceType; square: Square; special?: Kind }
export interface Setup {
  /** Special piece per starting square (squares are unique across the three armies). */
  specials?: Record<Square, Kind>
  /** Replaces the three standard armies (tests, scenarios). */
  pieces?: PieceSpec[]
  /** Seats in play. Default: red, blue and yellow (three players). Add 'g' for four. */
  players?: Player[]
  turn?: Player
  castling?: string[] // e.g. ['rK', 'rQ']
}
export type OutReason = 'checkmate' | 'stalemate' | 'resignation'
export interface Elimination { color: Player; reason: OutReason }
export type DrawReason = 'insufficient material' | 'no progress'
export type Result =
  | { winner: Player; reason: 'last player standing' }
  | { winner: null; reason: DrawReason }
export interface HistoryItem { color: Player; text: string }
export interface Snapshot {
  pieces: Piece[]
  turn: Player
  seats: Player[] // everyone who started the game, in turn order
  active: Player[]
  out: Elimination[]
  justOut: Elimination[] // eliminated by the latest action
  inCheck: boolean // the player to move
  checked: Player[] // every active player whose King is attacked right now
  effects: Effect[]
  events: string[]
  affected: Square[]
  history: HistoryItem[]
  lastMove?: Move & { captured?: PieceType }
  captured: Record<Player, PieceType[]> // keyed by the colour that was lost
  result?: Result
}
