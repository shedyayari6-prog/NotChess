import { describe, expect, it } from 'vitest'
import { legalAbilities, legalMoves, legalStoneWallCastle, snapshot } from './notchess'
import { PIECES } from './pieces'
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

it('uses the supplied PNG artwork paths for both legendary horses', () => {
  expect([PIECES.shadowHorse.art, PIECES.iceHorse.art]).toEqual([
    '/assets/pieces/special/mvp/Shadow Horse.png',
    '/assets/pieces/special/mvp/Ice Horse.png',
  ])
})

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
  it('freezes for two turns; the target stays capturable', () => {
    expect(options(g, 'c1')).toEqual(['e3'])
    expect(run(g, 'c1:e3').effects.find((e) => e.type === 'frozen')?.turns).toBe(2)
    expect(legalMoves(acts('c1:e3'), 'e3', g)).toEqual([])
    expect(legalMoves(acts('c1:e3 e8d8'), 'g1', g).length).toBeGreaterThan(0)
    expect(at(g, 'e3', 'c1:e3 e8d8 c1e3')?.type).toBe('b')
  })
  it('keeps the target frozen for its first two turns, then releases it', () => {
    const turn1 = 'c1:e3', turn2 = 'c1:e3 e8d8 g1g2', turn3 = 'c1:e3 e8d8 g1g2 d8e8 g2g1'
    expect(legalMoves(acts(turn1), 'e3', g)).toEqual([])
    expect(legalMoves(acts(turn2), 'e3', g)).toEqual([])
    expect(legalMoves(acts(turn3), 'e3', g).length).toBeGreaterThan(0)
    expect(run(g, turn3).effects.map((e) => e.type)).toEqual(['cooldown'])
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

describe('Dark Rook Stone Wall', () => {
  const g: Setup = { fen: '4k3/8/8/8/1n6/8/3Q4/R3K2R w KQ - 0 1', specials: { a1: 'sacreficer' } }

  it('offers the ability only for a legal castle with this rook and a clear sanctuary', () => {
    expect(legalStoneWallCastle([], 'a1', g)).toMatchObject({
      from: 'e1', to: 'c1', rook: 'a1', stoneWall: true,
    })
    expect(legalStoneWallCastle([], 'h1', g)).toBeUndefined()
    const occupiedByEnemy: Setup = { fen: '4k3/8/8/8/8/8/1r6/R3K2R w KQ - 0 1', specials: { a1: 'sacreficer' } }
    expect(legalStoneWallCastle([], 'a1', occupiedByEnemy)).toBeUndefined()
  })

  it('castles on activation, protects its sanctuary, lets allies leave, and expires after 3 full rounds', () => {
    const activate = legalStoneWallCastle([], 'a1', g)!
    const raised = snapshot([activate], g)
    expect(raised.pieces.find((p) => p.type === 'k' && p.color === 'w')?.square).toBe('c1')
    expect(raised.pieces.find((p) => p.special === 'sacreficer')?.square).toBe('d1')
    expect(raised.effects).toEqual([expect.objectContaining({
      type: 'stoneWall', owner: 'w', turns: 3, expires: 'turnEnd',
      squares: expect.arrayContaining(['b1', 'c1', 'd1', 'b2', 'c2', 'd2']),
    })])
    expect(legalStoneWallCastle([activate], 'd1', g)).toBeUndefined()
    expect(snapshot([{ from: 'e1', to: 'c1' }], g).effects).toEqual([])

    expect(legalMoves([activate], 'b4', g).map((move) => move.to)).not.toContain('c2')
    expect(legalMoves([activate], 'b4', g).map((move) => move.to)).toContain('a2')
    const firstRound = snapshot([activate, { from: 'b4', to: 'a2' }], g)
    expect(firstRound.effects[0].turns).toBe(2)
    expect(firstRound.inCheck).toBe(false)
    expect(legalMoves([activate, { from: 'b4', to: 'a2' }], 'd2', g).map((move) => move.to)).toContain('c3')

    const history: Action[] = [
      activate,
      { from: 'b4', to: 'a2' },
      { from: 'd2', to: 'c3' },
      { from: 'a2', to: 'b4' },
      { from: 'c3', to: 'd2' },
      { from: 'b4', to: 'a2' },
    ]
    for (let length = 1; length <= history.length; length++) {
      try {
        snapshot(history.slice(0, length), g)
      } catch {
        throw new Error(`Wall sequence failed at action ${length}: ${JSON.stringify(history[length - 1])}`)
      }
    }
    const expired = snapshot(history, g)
    expect(expired.effects.some((effect) => effect.type === 'stoneWall')).toBe(false)
    expect(expired.inCheck).toBe(true)
  })

  it('blocks sliding attacks through the sanctuary', () => {
    const rookSetup: Setup = { fen: 'r3k3/8/8/8/8/8/3Q4/R3K2R w KQ - 0 1', specials: { a1: 'sacreficer' } }
    const activate = legalStoneWallCastle([], 'a1', rookSetup)!
    const actions: Action[] = [activate, { from: 'a8', to: 'c8' }]
    expect(snapshot(actions, rookSetup).inCheck).toBe(false)
    expect(legalMoves(actions, 'c8', rookSetup).map((move) => move.to)).not.toContain('c1')
  })
})

describe('The Bomber', () => {
  it('removes a capturing Knight and records both losses', () => {
    const g = set('4k3/8/8/3p4/1N6/8/8/4K3 w', { d5: 'bomber' })
    const s = run(g, 'b4d5')
    expect(s.pieces.map((p) => p.square).sort()).toEqual(['e1', 'e8'])
    expect(s.captured).toEqual({ w: ['n'], b: ['p'] })
    expect(s.lastMove).toMatchObject({ from: 'b4', to: 'd5', captured: 'p' })
    expect(s.events).toContain("The Bomber's Deadly Payload removed both pieces.")
  })

  it('removes a capturing Bishop and records both losses', () => {
    const g = set('4k3/6b1/8/8/3P4/8/8/4K3 b', { d4: 'bomber' })
    const s = run(g, 'g7d4')
    expect(s.pieces.map((p) => p.square).sort()).toEqual(['e1', 'e8'])
    expect(s.captured).toEqual({ w: ['p'], b: ['b'] })
  })

  it('lets a King capture it without removing the King', () => {
    const g = set('4k3/8/8/8/8/8/3p4/4K3 w', { d2: 'bomber' })
    const s = run(g, 'e1d2')
    expect(s.pieces.map((p) => [p.type, p.square]).sort()).toEqual([['k', 'd2'], ['k', 'e8']])
    expect(s.captured).toEqual({ w: [], b: ['p'] })
  })

  it('cannot capture a King', () => {
    const g = set('8/8/8/3k4/4p3/8/8/4K3 w', { e4: 'bomber' })
    expect(legalMoves([], 'e4', g).map((m) => m.to)).not.toContain('d5')
    expect(() => run(g, 'e4d5')).toThrow('Illegal action')
  })
})

describe('Shadow Horse', () => {
  const g = set('4k3/8/8/8/r3N3/8/8/7K b', { e4: 'shadowHorse' })

  it('survives a non-King capture under the attacker and can escape next turn', () => {
    const captured = run(g, 'a4e4')
    const shadow = captured.pieces.find((p) => p.special === 'shadowHorse')
    expect([shadow?.square, shadow?.hidden, captured.pieces.find((p) => p.type === 'r')?.square]).toEqual(['e4', true, 'e4'])
    expect(captured.effects.map((e) => e.type)).toEqual(['shadowEscape', 'cooldown'])
    expect(captured.captured.b).toEqual([])
    expect(captured.lastMove).toMatchObject({ captured: 'n' })
    expect(legalMoves(acts('a4e4'), 'e4', g).map((m) => m.to)).toContain('f6')

    const escaped = run(g, 'a4e4 e4f6')
    expect(escaped.pieces.find((p) => p.special === 'shadowHorse')).toMatchObject({ square: 'f6', hidden: false })
    expect(escaped.pieces.find((p) => p.type === 'r' && p.color === 'b')?.square).toBe('e4')
    expect(escaped.effects.map((e) => e.type)).toEqual(['cooldown'])
  })

  it('has a 3-turn cooldown on Shadow Escape, counted in its owner turns', () => {
    expect(PIECES.shadowHorse.cooldown).toBe(3)
    // Ready again at the owner's 3rd following turn start (same rule as every other cooldown).
    expect([cooldown(g, 'a4e4'), cooldown(g, 'a4e4 e4f6 e8d8'), cooldown(g, 'a4e4 e4f6 e8d8 f6g4 d8e8')]).toEqual([2, 1, 0])
  })

  it('is captured normally while Shadow Escape is cooling down', () => {
    const trap = set('4kr2/8/8/8/r3N3/8/8/7K b', { e4: 'shadowHorse' })
    // Escapes once (and gives check), but the second capture kills it.
    const second = run(trap, 'a4e4 e4f6 f8f6')
    expect(second.pieces.some((p) => p.special === 'shadowHorse')).toBe(false)
    expect(second.captured.w).toContain('n')
    expect(second.effects.some((e) => e.type === 'shadowEscape')).toBe(false)
    // A capture on the horse's last cooling-down turn still kills it...
    expect(run(g, 'a4e4 e4f6 e8d8 f6g4 e4g4').pieces.some((p) => p.special === 'shadowHorse')).toBe(false)
    // ...but once the cooldown is over it can escape again.
    const again = run(g, 'a4e4 e4f6 e8d8 f6g4 d8e8 h1g1 e4g4')
    expect(again.pieces.find((p) => p.special === 'shadowHorse')).toMatchObject({ square: 'g4', hidden: true })
  })

  it('is eliminated if its owner makes another move, and a King capture does not activate it', () => {
    const skipped = run(g, 'a4e4 h1g1')
    expect(skipped.pieces.some((p) => p.special === 'shadowHorse')).toBe(false)
    expect(skipped.events).toContain('Shadow Horse was eliminated because it did not escape this turn.')

    const kingCapture = run(set('8/8/8/3k4/4N3/8/8/4K3 b', { e4: 'shadowHorse' }), 'd5e4')
    expect(kingCapture.pieces.some((p) => p.type === 'k' && p.square === 'e4')).toBe(true)
    expect(kingCapture.effects).toEqual([])
  })

  it('cannot capture a King', () => {
    const position = set('8/8/3k4/8/4N3/8/8/4K3 w', { e4: 'shadowHorse' })
    expect(legalMoves([], 'e4', position).map((m) => m.to)).not.toContain('d6')
    expect(() => run(position, 'e4d6')).toThrow('Illegal action')
  })
})

describe('Ice Horse', () => {
  it('lays a two-square trail, freezes an enemy for its turn, then expires', () => {
    const g = set('4k3/8/8/8/2b5/2N5/8/4K3 w', { c3: 'iceHorse', c4: 'wizard' })
    const s = run(g, 'c3d5')
    expect(s.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'iceTrail', squares: ['c4', 'c5'], turns: 1 }),
      expect.objectContaining({ type: 'frozen', pieceId: 'c4', owner: 'b', turns: 1 }),
    ]))
    expect(legalMoves(acts('c3d5'), 'c4', g)).toEqual([])
    expect(legalAbilities(acts('c3d5'), 'c4', g)).toEqual([])

    const afterBlack = run(g, 'c3d5 e8d8')
    expect(afterBlack.effects).toEqual([])
  })

  it('blocks other pieces from crossing the trail but does not trap or freeze the King', () => {
    const rookGame = set('4k3/8/2r5/8/8/2N5/8/4K3 w', { c3: 'iceHorse' })
    const rookMoves = legalMoves(acts('c3d5'), 'c6', rookGame).map((m) => m.to)
    expect(rookMoves).not.toContain('c5')
    expect(rookMoves).not.toContain('c4')

    const kingGame = set('8/8/2k5/8/8/2N5/8/4K3 w', { c3: 'iceHorse' })
    const state = run(kingGame, 'c3d5')
    expect(state.effects.some((e) => e.type === 'frozen' && e.pieceId === 'c6')).toBe(false)
    expect(legalMoves(acts('c3d5'), 'c6', kingGame).map((m) => m.to)).toContain('c5')
  })

  it('does not let Telekinesis bypass frozen-square movement restrictions', () => {
    const g = set('2b1k3/8/8/8/1n6/8/8/1N2K3 w', { b1: 'iceHorse', c8: 'wizard' })
    expect(options(g, 'c8', 'b1c3')).not.toContain('b4-b3')
  })

  it('cannot capture a King', () => {
    const position = set('8/8/3k4/8/4N3/8/8/4K3 w', { e4: 'iceHorse' })
    expect(legalMoves([], 'e4', position).map((m) => m.to)).not.toContain('d6')
    expect(() => run(position, 'e4d6')).toThrow('Illegal action')
  })
})
