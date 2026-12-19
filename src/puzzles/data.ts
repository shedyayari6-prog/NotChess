import type { Kind } from '../engine/types'
import { PUZZLES } from './puzzles.generated'
import type { Puzzle } from './types'

/** The order pieces appear in the puzzle list. */
export const PUZZLE_KINDS: readonly Kind[] = ['teleporter', 'guardian', 'bomber', 'shadowHorse', 'iceHorse', 'dragon', 'phoenix', 'wizard', 'iceMage', 'sacreficer']
export const PUZZLES_PER_PIECE = 5

export { PUZZLES }
export const puzzlesFor = (kind: string): Puzzle[] => PUZZLES.filter((p) => p.piece === kind)
export const isPuzzleKind = (kind: string): kind is Kind => (PUZZLE_KINDS as readonly string[]).includes(kind)
