import { describe, expect, it } from 'vitest'
import { classicArmy } from '../army/rules'
import { apply, botMove, legalMoves, start } from './four'

describe('four player', () => {
  it('starts with 64 pieces and 20 moves', () => {
    expect(start().b.filter(Boolean)).toHaveLength(64)
    expect(legalMoves(start())).toHaveLength(20)
  })
  it.each([
    ['dragon', 'iceHorse', 'iceMage', 'wizard'],
    ['bomber', 'shadowHorse', 'phoenix', 'sacreficer'],
    ['guardian', 'teleporter', 'dragon', 'shadowHorse'],
  ])('plays a bot game to one winner with %s, %s, %s, %s', (...kinds) => {
    const slot: Record<string, number> = { dragon: 3, iceHorse: 1, iceMage: 2, wizard: 5, bomber: 11, shadowHorse: 6, phoenix: 2, sacreficer: 7, guardian: 12, teleporter: 11 }
    const army = classicArmy()
    for (const k of kinds) army[slot[k]] = k
    let s = start(army), seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 3000 && s.winner === undefined; i++) s = apply(s, botMove(s, random))
    expect(s.winner).toBeDefined()
  }, 200_000)
})
