// Helpers to write, compare and enumerate engine actions. Pure: no React.
import { legalActions } from '../engine/notchess'
import type { Action, Setup } from '../engine/types'

/** "e2e4", "e7e8q" (promotion), "c1:e3" or "a3:e1-f1" (ability picks), "e1g1!" (Dark Rook castle). */
export function act(text: string): Action {
  if (text.includes(':')) {
    const [from, picks] = text.split(':')
    return { from, picks: picks.split('-') }
  }
  if (text.endsWith('!')) {
    const from = text.slice(0, 2), to = text.slice(2, 4)
    return { from, to, rook: (to[0] === 'g' ? 'h' : 'a') + from[1], stoneWall: true }
  }
  const move: Action = { from: text.slice(0, 2), to: text.slice(2, 4) }
  if (text.length === 5) (move as { promotion?: string }).promotion = text[4]
  return move
}

export function key(a: Action): string {
  if ('picks' in a && a.picks) return `${a.from}:${a.picks.join('-')}`
  if ('stoneWall' in a) return `${a.from}${a.to}!`
  return `${a.from}${a.to}${a.promotion ?? ''}`
}

export const sameAction = (a: Action, b: Action) => key(a) === key(b)

/** Every legal action for the side to move: moves, abilities and the Dark Rook castle. */
export const allActions = (actions: Action[], setup: Setup): Action[] => legalActions(actions, setup)
