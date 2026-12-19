import { describe, expect, it } from 'vitest'
import { snapshot } from '../engine/notchess'
import type { Action } from '../engine/types'
import { act, allActions, key } from './actions'
import { attempt } from './attempt'
import { isPuzzleKind, PUZZLES, PUZZLES_PER_PIECE, PUZZLE_KINDS, puzzlesFor } from './data'
import { parseGoal } from './registry'
import { puzzleText } from './texts'
import type { Puzzle } from './types'

const setupOf = (p: Puzzle) => ({ fen: p.fen, specials: p.specials })

/** Plays the puzzle by always choosing a winning action; returns how many winners each step had. */
function solve(p: Puzzle) {
  let played: Action[] = []
  const winners: number[] = []
  const legal: number[] = []
  for (let step = 0; step < p.steps.length; step++) {
    const options = allActions(played, setupOf(p))
    const good = options.filter((a) => attempt(p, step, played, a).ok)
    expect(good.length, `${p.id} step ${step + 1} has a solution`).toBeGreaterThan(0)
    winners.push(good.length); legal.push(options.length)
    const result = attempt(p, step, played, good[0])
    expect(result.ok).toBe(true)
    played = result.actions
    expect(result.ok && result.done, `${p.id} step ${step + 1} done flag`).toBe(step === p.steps.length - 1)
  }
  return { winners, legal, played }
}

describe('puzzle catalog', () => {
  it('has exactly 5 puzzles for each of the 10 special pieces', () => {
    expect(PUZZLE_KINDS).toHaveLength(10)
    for (const kind of PUZZLE_KINDS) expect(puzzlesFor(kind), kind).toHaveLength(PUZZLES_PER_PIECE)
    expect(PUZZLES).toHaveLength(50)
  })
  it('numbers them kind-1 to kind-5 with unique ids', () => {
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length)
    for (const kind of PUZZLE_KINDS) {
      const ids = puzzlesFor(kind).map((p) => p.id)
      const prefix = ids[0].replace(/-\d$/, '')
      expect(ids, kind).toEqual([1, 2, 3, 4, 5].map((n) => `${prefix}-${n}`))
    }
  })
  it('only knows real pieces', () => {
    expect(isPuzzleKind('dragon')).toBe(true)
    expect(isPuzzleKind('nope')).toBe(false)
  })
  it('has a goal and a hint in English, French and Arabic for every puzzle', () => {
    for (const p of PUZZLES) for (const lang of ['en', 'fr', 'ar'] as const) {
      const text = puzzleText(p.id, lang)
      expect(text?.goal.trim(), `${p.id} ${lang} goal`).toBeTruthy()
      expect(text?.hint.trim(), `${p.id} ${lang} hint`).toBeTruthy()
    }
  })
})

describe.each(PUZZLES)('puzzle $id', (p) => {
  it('is a valid position with White to move', () => {
    const s = snapshot([], setupOf(p))
    expect(s.turn).toBe('w')
    expect(s.result).toBeUndefined()
    expect(Object.values(p.specials)).toContain(p.piece)
    for (const sq of Object.keys(p.specials)) expect(s.pieces.some((x) => x.square === sq && x.color === 'w')).toBe(true)
  })
  it('has goals that parse and legal scripted replies', () => {
    for (const step of p.steps) {
      expect(() => parseGoal(step.goal)).not.toThrow()
      if (step.reply) expect(step.reply).toMatch(/^[a-h][1-8]/)
    }
  })
  it('can be solved, and is not solved by every move', () => {
    const { legal, winners } = solve(p)
    // The first step must make the player think: some legal action has to fail (unless it is the only move).
    expect(winners[0] < legal[0] || legal[0] === 1, `${p.id}: every legal move wins`).toBe(true)
  })
  it('lets the player see why a wrong move fails', () => {
    const options = allActions([], setupOf(p))
    const bad = options.find((a) => !attempt(p, 0, [], a).ok)
    if (bad) { const r = attempt(p, 0, [], bad); expect(r.ok).toBe(false); expect(r.actions.map(key)).toEqual([key(bad)]) }
  })
})

describe('actions', () => {
  it('writes and reads every kind of action', () => {
    expect(key(act('e2e4'))).toBe('e2e4')
    expect(key(act('e7e8q'))).toBe('e7e8q')
    expect(key(act('c1:e3'))).toBe('c1:e3')
    expect(key(act('a3:e1-f1'))).toBe('a3:e1-f1')
    expect(key(act('e1g1!'))).toBe('e1g1!')
  })
})
