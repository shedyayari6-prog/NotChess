// Movement and attack rules for three players.
import { AROUND, DIAG, KNIGHT, LINE, forwardOf, offset, rankOf, rightOf } from './geometry'
import { PIECES } from '../engine/pieces'
import type { Effect, Elimination, Piece, Player, Square } from './types'

export interface State {
  pieces: Piece[]; turn: Player; castling: string[]; half: number; ply: number
  effects: Effect[]; events: string[]; active: Player[]; out: Elimination[]; justOut: Elimination[]
}
export { AROUND, DIAG }

export const pieceAt = (s: State, sq: Square) => s.pieces.find((p) => p.square === sq && !p.hidden)
export const moverAt = (s: State, sq: Square) => s.pieces.find((p) => p.square === sq && p.color === s.turn && p.hidden) ?? pieceAt(s, sq)
export const has = (s: State, p: Piece, type: Effect['type']) => s.effects.some((e) => e.pieceId === p.id && e.type === type)
export const frozenSquare = (s: State, sq: Square, p: Piece) =>
  s.effects.some((e) => e.type === 'iceTrail' && e.pieceId !== p.id && e.squares?.includes(sq))
/** A Stone Wall keeps out everyone except its owner. */
export const stoneWallBlocks = (s: State, sq: Square, by: Player) =>
  s.effects.some((e) => e.type === 'stoneWall' && e.owner !== by && e.squares?.includes(sq))

export const gridOf = (s: State) => new Map<Square, Piece>(s.pieces.filter((p) => !p.hidden).map((p) => [p.square, p]))

/** Squares a piece reaches. `attacks` selects controlled squares instead of moves. A King is never a capture target. */
export function reach(s: State, p: Piece, attacks = false, grid = gridOf(s)): Square[] {
  const out: Square[] = []
  const pieceAt = (_: State, sq: Square) => grid.get(sq)
  const step = (dirs: number[][], slide = false) => {
    for (const [dx, dy] of dirs) {
      let sq = offset(p.square, dx, dy)
      while (sq) {
        const hit = pieceAt(s, sq)
        const frozen = !attacks && p.type !== 'k' && frozenSquare(s, sq, p)
        const walled = stoneWallBlocks(s, sq, p.color)
        const takesKing = !attacks && hit?.type === 'k'
        if (!frozen && !walled && !takesKing && (!hit || hit.color !== p.color)) out.push(sq)
        if (hit || frozen || walled || !slide) break
        sq = offset(sq, dx, dy)
      }
    }
  }
  if (p.type === 'p') {
    const [dx, dy] = forwardOf(p.color), [fx, fy] = rightOf(p.color)
    for (const side of [-1, 1]) {
      const sq = offset(p.square, dx + side * fx, dy + side * fy)
      if (!sq || stoneWallBlocks(s, sq, p.color)) continue
      if (attacks) out.push(sq)
      else {
        const hit = pieceAt(s, sq)
        if (hit && hit.color !== p.color && hit.type !== 'k' && !frozenSquare(s, sq, p)) out.push(sq)
      }
    }
    const one = attacks ? undefined : offset(p.square, dx, dy)
    if (one && !pieceAt(s, one) && !frozenSquare(s, one, p) && !stoneWallBlocks(s, one, p.color)) {
      out.push(one)
      const two = offset(one, dx, dy)
      if (rankOf(p.color, p.square) === 1 && two && !pieceAt(s, two)
        && !frozenSquare(s, two, p) && !stoneWallBlocks(s, two, p.color)) out.push(two)
    }
  } else if (p.type === 'n') step(KNIGHT)
  else if (p.type === 'k') step(AROUND)
  else step(p.type === 'r' ? LINE : p.type === 'b' ? DIAG : AROUND, true)
  if (p.special && PIECES[p.special].knightMoves) step(KNIGHT)
  return out
}

/** Is `sq` attacked by anyone who is not `me`? (Both opponents count.) */
export function attackedBy(s: State, sq: Square, me: Player) {
  const grid = gridOf(s)
  return s.pieces.some((p) => !p.hidden && p.color !== me && reach(s, p, true, grid).includes(sq))
}
export function inCheck(s: State, c: Player) {
  const king = s.pieces.find((p) => p.type === 'k' && p.color === c)
  return !!king && attackedBy(s, king.square, c)
}
