import { describe, expect, it } from 'vitest'
import { armiesToSetup, classicArmy } from '../army/rules'
import { snapshot } from '../engine/notchess'
import type { Action } from '../engine/types'
import { chooseAction } from './bot'

const fixed = () => 0

describe('bot', () => {
  it('takes a free queen', () => {
    expect(chooseAction([], '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 2000, 2, fixed)).toMatchObject({ from: 'd1', to: 'd5' })
  })
  it('finds mate in one', () => {
    const setup = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
    const a = chooseAction([], setup, 5000, 2, fixed)!
    expect(snapshot([a], setup).result).toEqual({ winner: 'w', reason: 'checkmate' })
  })
  it('only plays legal actions with special pieces', () => {
    const army = classicArmy()
    Object.assign(army, { 2: 'iceMage', 3: 'dragon', 5: 'wizard', 11: 'teleporter' })
    const setup = armiesToSetup(army, army)
    let actions: Action[] = []
    for (let i = 0; i < 30 && !snapshot(actions, setup).result; i++) {
      actions = [...actions, chooseAction(actions, setup, 50, 2)!]
      snapshot(actions, setup) // throws on an illegal action
    }
    expect(actions.length).toBeGreaterThan(0)
  }, 30_000)
})
