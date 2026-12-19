// Puzzle goals are written as short strings, so puzzles are plain data: "by:q+takes:r+keeps:q".
// Joined with "+" they must all hold. The same registry is used by the game and by the tests.
import type { PieceType } from '../engine/types'
import * as G from './goals'
import type { Goal } from './types'

const TYPES = ['q', 'r', 'b', 'n', 'p', 'k'] as const
const KINDS = ['phoenix', 'shadowHorse'] as const

const fixed: Record<string, Goal> = {
  any: () => true,
  mate: G.mate,
  ability: G.ability,
  notAbility: G.not(G.ability),
  freezes: G.freezesEnemy,
  revives: G.revivalPending,
  wall: G.wall,
}

export function goalByName(name: string): Goal {
  if (fixed[name]) return fixed[name]
  // Split at the first colon only: ability moves such as "g7:h6" contain more.
  const colon = name.indexOf(':')
  const head = colon < 0 ? name : name.slice(0, colon)
  const arg = colon < 0 ? '' : name.slice(colon + 1)
  const type = arg as PieceType
  switch (head) {
    case 'takes': return G.takes(type)
    case 'wins': return G.wins(type)
    case 'keeps': return G.keeps(type)
    case 'by': return G.by(type)
    case 'notby': return G.not(G.by(type))
    case 'alive': return G.alive(arg)
    case 'visible': return G.visible(arg)
    case 'play': return G.playing(...arg.split('/'))
  }
  throw new Error(`Unknown puzzle goal "${name}"`)
}

/** "by:q+takes:r" → one goal that needs every part. */
export const parseGoal = (text: string): Goal => G.all(...text.split('+').map(goalByName))

export const KNOWN = { TYPES, KINDS }
