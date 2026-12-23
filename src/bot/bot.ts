// A small NotChess opponent: alpha-beta search over the real engine, so every special rule applies.
import { actionsIn, play, positionInCheck, positionOf, type Position } from '../engine/notchess'
import type { Action, PieceType, Setup } from '../engine/types'

const VALUE: Record<PieceType, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
const MATE = 100_000

/** Score from the point of view of the side to move. */
function evaluate(s: Position) {
  let score = 0
  for (const p of s.pieces) {
    const x = p.square.charCodeAt(0) - 97, y = Number(p.square[1]) - 1
    const center = 7 - Math.abs(x - 3.5) - Math.abs(y - 3.5) // 0 in a corner, 6 in the middle
    let v = VALUE[p.type] + (p.special ? 60 : 0)
    if (p.type === 'p') v += (p.color === 'w' ? y - 1 : 6 - y) * 8 + center * 2
    else if (p.type !== 'k') v += center * (p.type === 'q' || p.type === 'r' ? 1 : 6)
    if (p.hidden) v /= 2
    score += p.color === s.turn ? v : -v
  }
  for (const e of s.effects) {
    const worth = e.type === 'resurrect' ? VALUE[e.piece!.type] / 2 : e.type === 'frozen' ? -40 : 0
    score += e.owner === s.turn ? worth : -worth
  }
  return score
}

/** Captures first, so alpha-beta can cut off early. */
function order(s: Position, actions: Action[]) {
  const at = new Map(s.pieces.map((p) => [p.square, p]))
  const guess = (a: Action) => {
    if (a.picks) return 1
    const victim = at.get(a.to)
    return (victim ? VALUE[victim.type] * 10 - VALUE[at.get(a.from)!.type] : 0) + (a.promotion === 'q' ? 8000 : 0)
  }
  return actions.sort((a, b) => guess(b) - guess(a))
}

function search(s: Position, depth: number, alpha: number, beta: number, deadline: number): number {
  if (Date.now() > deadline) throw new Error('out of time')
  const check = positionInCheck(s)
  if (depth <= 0 && !check) return evaluate(s)
  const actions = actionsIn(s)
  if (!actions.length) return check ? -MATE - depth : 0
  if (depth <= 0) return evaluate(s)
  for (const a of order(s, actions)) {
    const score = -search(play(s, a), depth - 1, -beta, -alpha, deadline)
    if (score >= beta) return beta
    if (score > alpha) alpha = score
  }
  return alpha
}

/**
 * Picks an action for the side to move. Searches one move deeper each pass until the time budget
 * runs out; the first pass always finishes.
 */
export function chooseAction(history: Action[], setup?: Setup, budgetMs = 1500, maxDepth = 3, random = Math.random): Action | undefined {
  const root = positionOf(history, setup)
  let ranked = order(root, actionsIn(root))
  const deadline = Date.now() + budgetMs
  let best = ranked[0]
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let top = -Infinity
      const scored = ranked.map((a) => {
        const next = play(root, a)
        // A little noise so games differ and the bot does not shuffle the same piece forever.
        const noise = random() * 12
        const score = -search(next, depth - 1, -Infinity, -(top - noise), depth === 1 ? Infinity : deadline) + noise
        top = Math.max(top, score)
        return { a, score }
      })
      scored.sort((x, y) => y.score - x.score)
      ranked = scored.map((x) => x.a)
      best = ranked[0]
    } catch (e) {
      if ((e as Error).message !== 'out of time') throw e
      break
    }
  }
  return best
}
