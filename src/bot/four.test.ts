import { describe, expect, it } from 'vitest'
import { apply, botMove, legalMoves, start } from './four'

describe('four player', () => {
  it('starts with 64 pieces and 20 moves', () => {
    expect(start().b.filter(Boolean)).toHaveLength(64)
    expect(legalMoves(start())).toHaveLength(20)
  })
  it('plays a bot game to a single winner', () => {
    let s = start(), seed = 1
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 3000 && s.winner === undefined; i++) s = apply(s, botMove(s, random))
    expect(s.winner).toBeDefined()
  }, 120_000)
})
