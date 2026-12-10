import { describe, expect, it } from 'vitest'
import { BASE_RANGE, MAX_RANGE, STEP, STEP_MS, compatible, pairAll, pickPartner, rangeFor } from './matchmaking'

const p = (id: string, rating: number, since = 0) => ({ id, rating, since })
describe('ranked matchmaking ranges', () => {
  it('starts narrow and widens with waiting time up to a cap', () => {
    expect(rangeFor(0)).toBe(BASE_RANGE)
    expect(rangeFor(STEP_MS - 1)).toBe(BASE_RANGE)
    expect(rangeFor(STEP_MS)).toBe(BASE_RANGE + STEP)
    expect(rangeFor(60_000)).toBe(BASE_RANGE + 6 * STEP)
    expect(rangeFor(10 * 60_000)).toBe(MAX_RANGE)
    expect(rangeFor(-5)).toBe(BASE_RANGE)
  })
  it('accepts similar ratings and rejects distant ones until someone has waited long enough', () => {
    expect(compatible(p('a', 1000), p('b', 1100), 0)).toBe(true)
    expect(compatible(p('a', 1000), p('b', 1101), 0)).toBe(false)
    expect(compatible(p('a', 1000, 0), p('b', 1400, 0), 59_000)).toBe(false)   // range 350
    expect(compatible(p('a', 1000, 0), p('b', 1400, 0), 60_000)).toBe(true)    // range 400
    expect(compatible(p('a', 1000, 0), p('b', 1400, 59_000), 60_000)).toBe(true) // the long waiter's window counts
  })
  it('never pairs a player with themselves', () => {
    expect(compatible(p('a', 1000), p('a', 1000), 0)).toBe(false)
    expect(pickPartner(p('a', 1000), [p('a', 1000)], 0)).toBeUndefined()
    expect(pairAll([p('a', 1000), p('a', 1000)], 0)).toEqual([])
  })
  it('picks the closest rating, then the longest waiter', () => {
    expect(pickPartner(p('me', 1000), [p('x', 1090), p('y', 1020), p('z', 1500)], 0)?.id).toBe('y')
    expect(pickPartner(p('me', 1000), [p('x', 1050, 5), p('y', 950, 1)], 0)?.id).toBe('y')
  })
  it('pairs everyone at most once, longest waiter first', () => {
    const pairs = pairAll([p('a', 1000, 3), p('b', 1010, 2), p('c', 1020, 1), p('d', 2000, 0)], 0)
    expect(pairs.length).toBe(1)
    expect(pairs[0].map((x) => x.id)).toEqual(['c', 'b'])
    expect(pairAll([p('a', 1000, 0), p('b', 1900, 0)], 10 * 60_000).length).toBe(0)   // beyond the cap
    expect(pairAll([p('a', 1000, 0), p('b', 1700, 0)], 10 * 60_000).length).toBe(1)
  })
})
