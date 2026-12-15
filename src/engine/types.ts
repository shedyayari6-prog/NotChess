// Library-agnostic contract: UI depends on this, never on chess.js.
export type Color = 'w' | 'b'
export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p'
export type Promotion = 'q' | 'r' | 'b' | 'n'
export type Square = string
export interface Piece { id: string; type: PieceType; color: Color; square: Square; special?: Kind; home?: Square; reborn?: boolean; hidden?: boolean }
export interface Move { from: Square; to: Square; promotion?: Promotion; picks?: undefined }
export interface Ability { from: Square; picks: Square[] }
export interface SacrificeAction { from: Square; sacrifices: Square[]; target: Square }
export type Action = Move | Ability | SacrificeAction
export type Kind = 'teleporter' | 'guardian' | 'bomber' | 'shadowHorse' | 'iceHorse' | 'dragon' | 'phoenix' | 'wizard' | 'iceMage' | 'sacreficer'
export interface Effect {
  id: string; pieceId: string; type: 'cooldown' | 'frozen' | 'resurrect' | 'shadowEscape' | 'iceTrail'; owner: Color
  created: number; turns: number; expires: 'turnStart' | 'turnEnd'; piece?: Piece; squares?: Square[]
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
  sacrificeEffect?: boolean
  captured: Record<Color, PieceType[]> // keyed by the colour that was lost
  result?: Result
  claim?: 'threefold repetition' | 'fifty-move rule'
}
