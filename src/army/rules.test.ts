import { expect, it } from 'vitest'
import { snapshot } from '../engine/notchess'
import { armiesToSetup, classicArmy, slotSquare, validateArmy } from './rules'

const owned = new Set(['dragon', 'phoenix'])
const army = (...edits: [number, string][]) => { const a = classicArmy(); edits.forEach(([i, p]) => (a[i] = p)); return a }
const ok = (a: string[]) => validateArmy(a, owned).length === 0

it('applies the army rules', () => {
  expect(ok(classicArmy())).toBe(true)
  expect(ok(army([3, 'dragon'], [2, 'phoenix']))).toBe(true)
  expect(ok(army([4, 'dragon']))).toBe(false)
  expect(ok(army([2, 'phoenix'], [5, 'phoenix']))).toBe(false)
  expect(ok(army([2, 'wizard']))).toBe(false)
  expect(ok(classicArmy().slice(1))).toBe(false)
})
it('places armies on the board mirrored', () => {
  expect([slotSquare('w', 3), slotSquare('b', 3), slotSquare('w', 8), slotSquare('b', 15)]).toEqual(['d1', 'd8', 'a2', 'h7'])
  const s = snapshot([], armiesToSetup(army([3, 'dragon']), army([2, 'phoenix'])))
  expect(s.pieces.filter((p) => p.special).map((p) => p.square).sort()).toEqual(['c8', 'd1'])
})
