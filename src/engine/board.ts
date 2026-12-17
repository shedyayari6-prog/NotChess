// Movement and attack rules.
import type { Color, Effect, Piece, Square } from './types'
import { PIECES } from './pieces'

export interface State {
  pieces: Piece[]; turn: Color; castling: string; ep?: Square; half: number; ply: number
  effects: Effect[]; events: string[]
}
const FILES = 'abcdefgh'
export const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const AROUND = [...LINE, ...DIAG]
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]

export function offset(s: Square, dx: number, dy: number): Square | undefined {
  const x = FILES.indexOf(s[0]) + dx, y = Number(s[1]) + dy
  return x >= 0 && x < 8 && y >= 1 && y <= 8 ? FILES[x] + y : undefined
}
export const pieceAt = (s: State, sq: Square) => s.pieces.find((p) => p.square === sq && !p.hidden)
export const moverAt = (s: State, sq: Square) => s.pieces.find((p) => p.square === sq && p.color === s.turn && p.hidden) ?? pieceAt(s, sq)
export const has = (s: State, p: Piece, type: Effect['type']) => s.effects.some((e) => e.pieceId === p.id && e.type === type)
export const frozenSquare = (s: State, sq: Square, p: Piece) =>
  s.effects.some((e) => e.type === 'iceTrail' && e.pieceId !== p.id && e.squares?.includes(sq))
export const stoneWallBlocks = (s: State, sq: Square, by: Color) =>
  s.effects.some((e) => e.type === 'stoneWall' && e.owner !== by && e.squares?.includes(sq))

/** Squares a piece reaches. `attacks` selects controlled squares instead of moves. */
export function reach(s: State, p: Piece, attacks = false): Square[] {
  const out: Square[] = []
  const step = (dirs: number[][], slide = false) => {
    for (const [dx, dy] of dirs) {
      let sq = offset(p.square, dx, dy)
      while (sq) {
        const hit = pieceAt(s, sq)
        const frozen = !attacks && p.type !== 'k' && frozenSquare(s, sq, p)
        const walled = stoneWallBlocks(s, sq, p.color)
        if (!frozen && !walled && (!hit || hit.color !== p.color)) out.push(sq)
        if (hit || frozen || walled || !slide) break
        sq = offset(sq, dx, dy)
      }
    }
  }
  if (p.type === 'p') {
    const d = p.color === 'w' ? 1 : -1
    for (const dx of [-1, 1]) {
      const sq = offset(p.square, dx, d)
      if (sq && !stoneWallBlocks(s, sq, p.color)
        && (attacks || !frozenSquare(s, sq, p) && (sq === s.ep || (pieceAt(s, sq) && pieceAt(s, sq)!.color !== p.color)))) out.push(sq)
    }
    const one = offset(p.square, 0, d)
    if (!attacks && one && !pieceAt(s, one) && !frozenSquare(s, one, p) && !stoneWallBlocks(s, one, p.color)) {
      out.push(one)
      const two = offset(one, 0, d)
      if (p.square[1] === (d === 1 ? '2' : '7') && two && !pieceAt(s, two)
        && !frozenSquare(s, two, p) && !stoneWallBlocks(s, two, p.color)) out.push(two)
    }
  } else if (p.type === 'n') step(KNIGHT)
  else if (p.type === 'k') step(AROUND)
  else step(p.type === 'r' ? LINE : p.type === 'b' ? DIAG : AROUND, true)
  if (p.special && PIECES[p.special].knightMoves) step(KNIGHT)
  return out
}

export const attacked = (s: State, sq: Square, by: Color) => s.pieces.some((p) => !p.hidden && p.color === by && reach(s, p, true).includes(sq))
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export function inCheck(s: State, c: Color) {
  const king = s.pieces.find((p) => p.type === 'k' && p.color === c)
  return !!king && attacked(s, king.square, other(c))
}
