// Active ability targeting and execution. Each option is the list of squares the player picks.
import { AROUND, DIAG, frozenSquare, has, inCheck, pieceAt, stoneWallBlocks, type State } from './board'
import { PROMOTION_RANK, offset, rankOf } from './geometry'
import { PIECES } from '../engine/pieces'
import type { Piece, Square } from './types'

export function abilityTargets(s: State, p: Piece): Square[][] {
  const kind = p.special && PIECES[p.special].active
  if (!kind || has(s, p, 'cooldown') || has(s, p, 'frozen')) return []
  const out: Square[][] = []
  if (kind === 'kingExchange') {
    const king = s.pieces.find((q) => q.type === 'k' && q.color === p.color)
    // A pawn may not be swapped onto or past its promotion rank.
    if (king && inCheck(s, p.color) && rankOf(p.color, king.square) < PROMOTION_RANK
      && !frozenSquare(s, king.square, p) && !stoneWallBlocks(s, king.square, p.color))
      out.push([king.square])
  } else if (kind === 'freeze') {
    for (const [dx, dy] of DIAG) {
      for (let i = 1; i <= 3; i++) {
        const sq = offset(p.square, dx * i, dy * i)
        if (!sq || stoneWallBlocks(s, sq, p.color)) break
        const hit = pieceAt(s, sq)
        if (hit) {
          if (hit.color !== p.color && hit.type !== 'k') out.push([sq])
          break
        }
      }
    }
  } else if (kind === 'telekinesis') {
    for (const t of s.pieces) {
      if (t.color !== p.color || t.type === 'k' || has(s, t, 'frozen')) continue
      for (const [dx, dy] of AROUND) {
        const to = offset(t.square, dx, dy)
        if (to && !pieceAt(s, to) && !frozenSquare(s, to, t) && !stoneWallBlocks(s, to, p.color)
          && !(t.type === 'p' && rankOf(t.color, to) >= PROMOTION_RANK)) out.push([t.square, to])
      }
    }
  }
  return out
}

/** Mutates a cloned state. */
export function useAbility(s: State, p: Piece, picks: Square[]) {
  const def = PIECES[p.special!]
  const target = pieceAt(s, picks[0])!
  const add = (piece: Piece, type: 'cooldown' | 'frozen', turns: number) => s.effects.push({
    id: `${type}-${piece.id}-${s.ply}`, pieceId: piece.id, type, owner: piece.color,
    created: s.ply, turns, expires: type === 'frozen' ? 'turnEnd' : 'turnStart',
  })
  if (def.active === 'kingExchange') [p.square, target.square] = [target.square, p.square]
  else if (def.active === 'telekinesis') target.square = picks[1]
  else if (def.active === 'freeze') add(target, 'frozen', def.duration ?? 1)
  if (def.cooldown) add(p, 'cooldown', def.cooldown)
}
