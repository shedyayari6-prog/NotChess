// Library-agnostic contract: UI depends on this, never on chess.js.
export type Color = 'w' | 'b'
export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p'
export type Promotion = 'q' | 'r' | 'b' | 'n'
export type Square = string
export interface Piece { id: string; type: PieceType; color: Color; square: Square; special?: Kind; home?: Square; reborn?: boolean }
export interface Move { from: Square; to: Square; promotion?: Promotion; picks?: undefined }
export interface Ability { from: Square; picks: Square[] }
export type Action = Move | Ability
export type Kind = 'teleporter' | 'guardian' | 'dragon' | 'phoenix' | 'wizard' | 'iceMage'
export interface Effect {
  id: string; pieceId: string; type: 'cooldown' | 'frozen' | 'resurrect'; owner: Color
  created: number; turns: number; expires: 'turnStart' | 'turnEnd'; piece?: Piece
}
export type Setup = string | { fen?: string; specials?: Record<Square, Kind> }
export type DrawReason =
  | 'stalemate' | 'insufficient material' | 'fivefold repetition' | 'seventy-five-move rule'
  | 'threefold repetition' | 'fifty-move rule' | 'agreement'
export type Result =
  | { winner: Color; reason: 'checkmate' | 'resignation' | 'timeout' | 'abandonment' }
  | { winner: null; reason: DrawReason }
export interface Snapshot {
  pieces: Piece[]
  turn: Color
  inCheck: boolean
  effects: Effect[]
  events: string[]
  affected: Square[]
  history: string[]
  lastMove?: Move & { captured?: PieceType }
  captured: Record<Color, PieceType[]> // keyed by the colour that was lost
  result?: Result
  claim?: 'threefold repetition' | 'fifty-move rule'
}
