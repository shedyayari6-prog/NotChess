// Building blocks for what a puzzle step asks the player to achieve.
import type { Action, PieceType } from '../engine/types'
import { act, sameAction } from './actions'
import type { Goal } from './types'

const usedAbility = (a: Action) => 'picks' in a && Boolean(a.picks)

/** The opponent is checkmated. */
export const mate: Goal = ({ after }) => after.result?.reason === 'checkmate' && after.result.winner === 'w'

/** White captured a piece of this type with this action. */
export const takes = (type: PieceType): Goal => ({ before, after }) => after.captured.b.length > before.captured.b.length && after.captured.b.at(-1) === type

/** White ends up with more captured material of this type than before (after the reply, if any). */
export const wins = (type: PieceType): Goal => ({ before, after, reply }) =>
  (reply ?? after).captured.b.filter((p) => p === type).length > before.captured.b.filter((p) => p === type).length

/** White did not lose this piece type by the end of the step (reply included). */
export const keeps = (type: PieceType): Goal => ({ before, after, reply }) => {
  const end = reply ?? after
  return end.pieces.filter((p) => p.color === 'w' && p.type === type).length >= before.pieces.filter((p) => p.color === 'w' && p.type === type).length
}

/** The action is exactly one of these. */
export const playing = (...moves: string[]): Goal => ({ action }) => moves.some((m) => sameAction(act(m), action))

/** The player used the piece's special ability (not a normal move). */
export const ability: Goal = ({ action }) => usedAbility(action)

export const all = (...goals: Goal[]): Goal => (c) => goals.every((g) => g(c))
export const any = (...goals: Goal[]): Goal => (c) => goals.some((g) => g(c))
export const not = (goal: Goal): Goal => (c) => !goal(c)

/** The square holds a White piece of this type at the end of the step (reply included). */
export const holds = (square: string, type: PieceType): Goal => ({ after, reply }) =>
  (reply ?? after).pieces.some((p) => !p.hidden && p.square === square && p.color === 'w' && p.type === type)

/** White has a piece of this special kind on the board at the end of the step. */
export const alive = (kind: string): Goal => ({ after, reply }) => (reply ?? after).pieces.some((p) => p.color === 'w' && p.special === kind)
/** Black has no piece of this special kind or type on the given square at the end of the step. */
export const emptied = (square: string): Goal => ({ after, reply }) => !(reply ?? after).pieces.some((p) => !p.hidden && p.square === square)

/** An enemy piece is frozen (by the Ice Horse's trail) after the action. */
export const freezesEnemy: Goal = ({ after }) => after.effects.some((e) => e.type === 'frozen' && e.owner === 'b')
/** One of White's pieces is waiting to rise again (Phoenix), after the reply if there is one. */
export const revivalPending: Goal = ({ after, reply }) => (reply ?? after).effects.some((e) => e.type === 'resurrect' && e.owner === 'w')
/** The action is the Dark Rook's castle with a Stone Wall. */
export const wall: Goal = ({ action }) => 'stoneWall' in action
/** A White piece of this special kind is on the board and not hidden at the end of the step. */
export const visible = (kind: string): Goal => ({ after, reply }) => (reply ?? after).pieces.some((p) => p.color === 'w' && p.special === kind && !p.hidden)

/** The action is made by a White piece of this type (for example "the Queen takes"). */
export const by = (type: PieceType): Goal => ({ before, action }) => before.pieces.some((p) => p.color === 'w' && !p.hidden && p.square === action.from && p.type === type)
