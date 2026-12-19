import type { Action, Kind, Snapshot } from '../engine/types'

/** What a goal can look at after the player's action. */
export interface GoalContext {
  before: Snapshot
  after: Snapshot
  action: Action
  /** The position after the scripted reply, when the step has one. */
  reply?: Snapshot
}
export type Goal = (c: GoalContext) => boolean

/**
 * One decision for the player. `goal` is a goal string (see registry.ts). `reply` is the opponent's
 * scripted answer once the step is solved, e.g. "d6e5".
 */
export interface Step { goal: string; reply?: string }

export interface Puzzle {
  id: string
  piece: Kind
  /** The player is always White. */
  fen: string
  specials: Record<string, Kind>
  steps: Step[]
}
