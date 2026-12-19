// The rules of a puzzle, with no UI: judge one action and say what happens next.
import { snapshot } from '../engine/notchess'
import type { Action } from '../engine/types'
import { act } from './actions'
import { parseGoal } from './registry'
import type { Puzzle } from './types'

export type Attempt =
  | { ok: false; actions: Action[] }
  | { ok: true; done: false; actions: Action[] }
  | { ok: true; done: true; actions: Action[] }

/**
 * `actions` is every action played so far (player and scripted replies), `step` the current step.
 * A wrong action is returned appended, so the player can see what it did.
 */
export function attempt(puzzle: Puzzle, step: number, actions: Action[], action: Action): Attempt {
  const setup = { fen: puzzle.fen, specials: puzzle.specials }
  const current = puzzle.steps[step]
  const before = snapshot(actions, setup)
  const played = [...actions, action]
  const after = snapshot(played, setup)
  const replyAction = current.reply ? act(current.reply) : undefined
  const withReply = replyAction ? [...played, replyAction] : played
  // The scripted reply only makes sense after the intended move. After any other move it may even be illegal.
  let reply
  if (replyAction) {
    try { reply = snapshot(withReply, setup) } catch { return { ok: false, actions: played } }
  }
  if (!parseGoal(current.goal)({ before, after, action, reply })) return { ok: false, actions: played }
  const last = step === puzzle.steps.length - 1
  return { ok: true, done: last, actions: withReply } as Attempt
}
