import { describe, expect, it } from 'vitest'
import { legalAbilities, legalMoves, snapshot } from './notchess'
import type { Action, Kind, Setup } from './types'

const acts = (s: string): Action[] => s.split(' ').filter(Boolean).map((t) => t.includes(':')
  ? { from: t.split(':')[0], picks: t.split(':')[1].split('-') }
  : { from: t.slice(0, 2), to: t.slice(2) })
const set = (fen: string, specials: Record<string, Kind>): Setup => ({ fen: `${fen} - - 0 1`, specials })
const run = (g: Setup, m = '') => snapshot(acts(m), g)
const options = (g: Setup, from: string, m = '') => legalAbilities(acts(m), from, g).map((a) => a.picks.join('-'))
const at = (g: Setup, sq: string, m = '') => run(g, m).pieces.find((p) => p.square === sq)
const cooldown = (g: Setup, m: string) => run(g, m).effects.find((e) => e.type === 'cooldown')?.turns ?? 0
const rounds = (n: number, a: string, b: string) => {
  const flip = (m: string) => m.slice(2) + m.slice(0, 2)
  return Array.from({ length: n }, (_, i) => (i % 2 ? `${flip(a)} ${flip(b)}` : `${a} ${b}`)).join(' ')
}

describe('Teleporter', () => {
  const g = set('4r2k/8/8/8/8/P7/8/4K3 w', { a3: 'teleporter' })
  it('swaps with its own King to escape check', () => {
    expect(options(g, 'a3')).toEqual(['e1'])
    expect([at(g, 'a3', 'a3:e1')?.type, at(g, 'e1', 'a3:e1')?.type]).toEqual(['k', 'p'])
  })
  it('refuses an attacked or still-checked destination', () => {
    expect(options(set('r3r2k/8/8/8/8/P7/8/4K3 w', { a3: 'teleporter' }), 'a3')).toEqual([])
    expect(options(set('4r2k/8/8/8/8/4P3/8/4K3 w', { e3: 'teleporter' }), 'e3')).toEqual([])
  })
  it('cools down for six owner turns', () => {
    const wait = (n: number) => `a3:e1 h8g8 ${rounds(n - 1, 'a3b3', 'g8h8')}`.trim()
    expect([cooldown(g, 'a3:e1'), cooldown(g, wait(1)), cooldown(g, wait(6))]).toEqual([6, 5, 0])
  })
  it('cannot act after checkmate', () => {
    const mate = set('r5k1/8/8/8/8/P7/5PPP/r5K1 w', { a3: 'teleporter' })
    expect([run(mate).result?.reason, options(mate, 'a3')]).toEqual(['checkmate', []])
  })
})

describe('Guardian', () => {
  const g = set('4k3/8/8/3r4/8/8/3NP3/6K1 b', { e2: 'guardian' })
  it('dies instead, once', () => {
    const s = run(g, 'd5d2')
    expect(s.pieces.map((p) => p.square).sort()).toEqual(['d2', 'd5', 'e8', 'g1'])
    expect(s.events[0]).toContain('sacrificed')
    expect(at(g, 'd2', 'd5d2 g1g2 d5d2')?.type).toBe('r')
  })
  it('never covers the King or exposes it', () => {
    expect(run(set('4k3/8/8/8/8/8/3P4/r3K3 w', { d2: 'guardian' })).inCheck).toBe(true)
    const pinned = set('4r1k1/8/8/1b6/8/3N4/4P3/4K3 b', { e2: 'guardian' })
    expect(at(pinned, 'd3', 'b5d3')?.type).toBe('b')
  })
})

it('Dragon moves as Queen and Knight without jumping lines', () => {
  const to = legalMoves([], 'd4', set('4k3/8/8/8/3Q4/8/3P4/K7 w', { d4: 'dragon' })).map((m) => m.to)
  expect(to).toEqual(expect.arrayContaining(['d8', 'h8', 'e6', 'b3']))
  expect(to).not.toContain('d1')
  expect(to).not.toContain('d2')
})

describe('Phoenix', () => {
  const g = set('2r3k1/8/8/8/8/8/6K1/2B5 b', { c1: 'phoenix' })
  const back = 'c8c1 g2g3 c1c8'
  it('is pending, then returns on the second owner turn', () => {
    expect(run(g, 'c8c1').effects[0].type).toBe('resurrect')
    expect(at(g, 'c1', back)?.special).toBe('phoenix')
  })
  it('is lost if the square is occupied', () => {
    const s = run(g, 'c8c1 g2g3 g8g7')
    expect([s.effects.length, s.pieces.length]).toEqual([0, 3])
  })
  it('returns only once', () => expect(run(g, `${back} g3g2 c8c1`).effects).toEqual([]))
  it('does not return after the match ends', () => {
    const m = set('2r3k1/8/8/8/2B5/8/5PPP/6K1 b', { c4: 'phoenix' })
    const s = run(m, 'c8c4 g1h1 c4c1')
    expect([s.result?.reason, s.pieces.some((p) => p.special)]).toEqual(['checkmate', false])
  })
})

describe('Wizard', () => {
  const g = set('4k3/8/8/p7/8/8/N7/2B1K3 w', { c1: 'wizard' })
  it('moves a friendly non-King piece to an empty neighbour', () => {
    expect(at(g, 'a3', 'c1:a2-a3')?.type).toBe('n')
    const o = options(g, 'c1')
    expect(o.some((x) => /^(e1|a5)/.test(x) || x === 'c1-e1')).toBe(false)
  })
  it('cannot expose its King, but can block a check', () => {
    const pin = options(set('4r2k/8/8/8/8/8/4N3/2B1K3 w', { c1: 'wizard' }), 'c1')
    expect(pin).toContain('e2-e3')
    expect(pin).not.toContain('e2-d3')
    expect(options(set('4r2k/8/8/8/8/8/3N4/2B1K3 w', { c1: 'wizard' }), 'c1')).toContain('d2-e2')
  })
  it('cools down for four owner turns', () => {
    const wait = (n: number) => `c1:a2-a3 e8d8 ${rounds(n - 1, 'e1f1', 'd8e8')}`.trim()
    expect([cooldown(g, wait(1)), cooldown(g, wait(4))]).toEqual([3, 0])
  })
})

describe('Ice Mage', () => {
  const g = set('4k3/8/8/8/8/4r3/8/2B3K1 w', { c1: 'iceMage' })
  it('freezes for one turn; the target stays capturable', () => {
    expect(options(g, 'c1')).toEqual(['e3'])
    expect(legalMoves(acts('c1:e3'), 'e3', g)).toEqual([])
    expect(legalMoves(acts('c1:e3 e8d8'), 'g1', g).length).toBeGreaterThan(0)
    expect(run(g, 'c1:e3 e8d8').effects.map((e) => e.type)).toEqual(['cooldown'])
    expect(at(g, 'e3', 'c1:e3 e8d8 c1e3')?.type).toBe('b')
  })
  it('respects King, path and range limits', () => {
    for (const fen of ['8/8/8/8/8/4k3/8/2B3K1', '4k3/8/8/8/8/4r3/3P4/2B3K1', '4k3/8/8/6r1/8/8/8/2B3K1'])
      expect(options(set(`${fen} w`, { c1: 'iceMage' }), 'c1')).toEqual([])
  })
  it('disables abilities and cools down for five turns', () => {
    const duel = set('4k3/8/8/8/8/4b3/p7/2B4K w', { c1: 'iceMage', e3: 'wizard' })
    expect(options(duel, 'e3', 'c1:e3')).toEqual([])
    const wait = (n: number) => `c1:e3 e8d8 ${rounds(n - 1, 'g1g2', 'd8e8')}`.trim()
    expect([cooldown(g, wait(1)), cooldown(g, wait(5))]).toEqual([4, 0])
  })
})
