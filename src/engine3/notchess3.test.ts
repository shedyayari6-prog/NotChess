import { describe, expect, it } from 'vitest'
import { armiesToSetup3, slotSquare3 } from './armies3'
import { ALL_SQUARES, PLAYERS, THREE_PLAYERS, rankOf } from './geometry'
import { legalAbilities, legalMoves, legalStoneWallCastle, snapshot } from './notchess3'
import type { Action, Piece, PieceSpec, Player, Setup } from './types'

const K = (color: Player, square: string): PieceSpec => ({ color, type: 'k', square })
const P = (color: Player, type: PieceSpec['type'], square: string, special?: PieceSpec['special']): PieceSpec => ({ color, type, square, special })
const at = (pieces: Piece[], sq: string) => pieces.find((p) => p.square === sq)
const movesOf = (actions: Action[], setup?: Setup) => snapshot(actions, setup).pieces
  .filter((p) => p.color === snapshot(actions, setup).turn).flatMap((p) => legalMoves(actions, p.square, setup))
const bare = (pieces: PieceSpec[], turn: Player): Setup => ({ pieces, turn, castling: [] })

describe('board and armies', () => {
  it('is a 14×14 cross with 160 squares', () => {
    expect(ALL_SQUARES).toHaveLength(160)
    expect(ALL_SQUARES).not.toContain('a1')
    expect(ALL_SQUARES).toContain('d1')
    expect(ALL_SQUARES).toContain('a4')
  })
  it('places three identical armies of 16, rotated about the centre', () => {
    const s = snapshot([])
    for (const c of THREE_PLAYERS) expect(s.pieces.filter((p) => p.color === c)).toHaveLength(16)
    expect(at(s.pieces, 'h1')).toMatchObject({ color: 'r', type: 'k' })
    expect(at(s.pieces, 'g1')).toMatchObject({ color: 'r', type: 'q' })
    expect(at(s.pieces, 'a7')).toMatchObject({ color: 'b', type: 'k' })
    expect(at(s.pieces, 'a8')).toMatchObject({ color: 'b', type: 'q' })
    expect(at(s.pieces, 'g14')).toMatchObject({ color: 'y', type: 'k' })
    expect(at(s.pieces, 'h14')).toMatchObject({ color: 'y', type: 'q' })
    expect(at(s.pieces, 'b4')).toMatchObject({ color: 'b', type: 'p' })
    expect(at(s.pieces, 'd13')).toMatchObject({ color: 'y', type: 'p' })
    for (const p of s.pieces) expect(rankOf(p.color, p.square)).toBe(p.type === 'p' ? 1 : 0)
  })
  it('gives every player 20 opening moves', () => {
    for (const turn of THREE_PLAYERS) expect(movesOf([], { turn })).toHaveLength(20)
  })
  it('keeps the turn order red, blue, yellow', () => {
    const a: Action[] = [{ from: 'e2', to: 'e3' }, { from: 'b5', to: 'c5' }, { from: 'e13', to: 'e12' }]
    expect(snapshot(a).turn).toBe('r')
    expect(snapshot(a).history.map((h) => h.color)).toEqual(['r', 'b', 'y'])
  })
  it('rejects illegal actions', () => {
    expect(() => snapshot([{ from: 'e2', to: 'e5' }])).toThrow()
    expect(() => snapshot([{ from: 'b5', to: 'c5' }])).toThrow() // not blue's turn
  })
  it('pins work across the rotated geometry (opening f2 exposes the g1–a7 diagonal to blue)', () => {
    const a: Action[] = [{ from: 'f2', to: 'f4' }]
    expect(legalMoves(a, 'b6')).toEqual([])
    expect(legalMoves(a, 'b5').length).toBeGreaterThan(0)
  })
  it('maps army slots to squares', () => {
    expect(slotSquare3('r', 3)).toBe('g1')
    expect(slotSquare3('b', 11)).toBe('b8')
    expect(slotSquare3('y', 8)).toBe('k13')
    const army = ['rook', 'knight', 'iceMage', 'queen', 'king', 'bishop', 'knight', 'rook', ...Array<string>(8).fill('pawn')]
    const setup = armiesToSetup3({ r: army, b: army, y: army })
    expect(setup.specials).toEqual({ f1: 'iceMage', a9: 'iceMage', i14: 'iceMage' })
    expect(armiesToSetup3({ g: army }, ['r', 'b', 'y', 'g']).specials).toEqual({ n6: 'iceMage' })
  })
})

describe('check, elimination and winning', () => {
  const base: PieceSpec[] = [
    K('r', 'h1'), P('r', 'p', 'g2'), P('r', 'p', 'h2'), P('r', 'p', 'i2'),
    K('b', 'a7'), K('y', 'g14'), P('y', 'r', 'd5'),
  ]
  const setup = bare(base, 'y')
  it('checkmate eliminates the player and the game goes on with the other two', () => {
    const s = snapshot([{ from: 'd5', to: 'd1' }], setup)
    expect(s.out).toEqual([{ color: 'r', reason: 'checkmate' }])
    expect(s.justOut).toEqual([{ color: 'r', reason: 'checkmate' }])
    expect(s.pieces.some((p) => p.color === 'r')).toBe(false)
    expect(s.active).toEqual(['b', 'y'])
    expect(s.turn).toBe('b')
    expect(s.result).toBeUndefined()
  })
  it('the last player standing wins and nothing more can be played', () => {
    const s = snapshot([{ from: 'd5', to: 'd1' }, { resign: true }], setup)
    expect(s.result).toEqual({ winner: 'y', reason: 'last player standing' })
    expect(() => snapshot([{ from: 'd5', to: 'd1' }, { resign: true }, { from: 'g14', to: 'g13' }], setup)).toThrow()
  })
  it('stalemate also takes a player out', () => {
    const pieces = [K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), P('y', 'q', 'g5'), P('b', 'r', 'k2')]
    const s = snapshot([{ from: 'g5', to: 'g3' }], bare(pieces, 'y'))
    expect(s.out).toEqual([{ color: 'r', reason: 'stalemate' }])
  })
  it('a check from either opponent counts and every checked king is reported', () => {
    const quiet = snapshot([], bare([K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), P('b', 'r', 'a2')], 'r'))
    expect(quiet.checked).toEqual([])
    const t = snapshot([], bare([K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), P('b', 'r', 'h8')], 'r'))
    expect(t.checked).toEqual(['r'])
    expect(t.inCheck).toBe(true)
    const u = snapshot([], bare([K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), P('y', 'r', 'h8')], 'b'))
    expect(u.checked).toEqual(['r'])
    expect(u.inCheck).toBe(false)
  })
  it('a pinned piece cannot leave the line and a King is never capturable', () => {
    const pieces = [K('r', 'h1'), P('r', 'r', 'h3'), P('y', 'r', 'h10'), K('b', 'a7'), K('y', 'g14')]
    const moves = legalMoves([], 'h3', bare(pieces, 'r'))
    expect(moves.every((m) => m.to[0] === 'h')).toBe(true)
    expect(moves.some((m) => m.to === 'h10')).toBe(true)
    const blueRook = [K('r', 'h1'), K('b', 'a7'), P('b', 'r', 'h5'), K('y', 'g14')]
    expect(legalMoves([], 'h5', bare(blueRook, 'b')).some((m) => m.to === 'h1')).toBe(false)
  })
})

describe('pawns', () => {
  it('promote on the 11th rank, blue sideways', () => {
    const pieces = [K('r', 'h1'), P('r', 'p', 'e10'), K('b', 'a7'), P('b', 'p', 'j5'), K('y', 'g14')]
    expect(rankOf('r', 'e10')).toBe(9)
    const r = legalMoves([], 'e10', bare(pieces, 'r'))
    expect(r.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r'])
    expect(r.every((m) => m.to === 'e11')).toBe(true)
    expect(legalMoves([], 'j5', bare(pieces, 'b')).every((m) => m.to === 'k5')).toBe(true)
    const s = snapshot([{ from: 'e10', to: 'e11', promotion: 'q' }], bare(pieces, 'r'))
    expect(at(s.pieces, 'e11')).toMatchObject({ type: 'q', color: 'r' })
  })
  it('capture diagonally forward in their own direction, from either opponent', () => {
    // blue pawn b5 (moving right): captures on c6 (up-right) and c4 (down-right)
    const pieces = [K('r', 'h1'), K('b', 'a7'), P('b', 'p', 'b5'), P('y', 'p', 'c6'), P('r', 'n', 'c4'), K('y', 'g14')]
    expect(legalMoves([], 'b5', bare(pieces, 'b')).map((m) => m.to).sort()).toEqual(['c4', 'c5', 'c6', 'd5'])
    // yellow pawns move down
    const y = [K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), P('y', 'p', 'e13'), P('r', 'p', 'd12')]
    expect(legalMoves([], 'e13', bare(y, 'y')).map((m) => m.to).sort()).toEqual(['d12', 'e11', 'e12'])
  })
})

describe('castling', () => {
  const pieces = [K('r', 'h1'), P('r', 'r', 'k1'), K('b', 'a7'), P('b', 'r', 'a4'), K('y', 'g14'), P('y', 'r', 'd14')]
  const setup = (turn: Player): Setup => ({ pieces, turn })
  it('works for every side, rotated', () => {
    expect(legalMoves([], 'h1', setup('r')).map((m) => m.to)).toContain('j1')
    expect(legalMoves([], 'a7', setup('b')).map((m) => m.to)).toContain('a5')
    expect(legalMoves([], 'g14', setup('y')).map((m) => m.to)).toContain('e14')
    const done = snapshot([{ from: 'h1', to: 'j1' }], setup('r'))
    expect(at(done.pieces, 'j1')).toMatchObject({ type: 'k' })
    expect(at(done.pieces, 'i1')).toMatchObject({ type: 'r' })
    expect(done.history[0].text).toBe('O-O')
    const blue = snapshot([{ from: 'a7', to: 'a5' }], setup('b'))
    expect(at(blue.pieces, 'a6')).toMatchObject({ type: 'r', color: 'b' })
  })
  it('is refused through a square attacked by the other opponent', () => {
    const attacked = [...pieces, P('y', 'r', 'i9')]
    expect(legalMoves([], 'h1', { pieces: attacked, turn: 'r' }).map((m) => m.to)).not.toContain('j1')
    const blueAttacker = [...pieces, P('b', 'r', 'i9')]
    expect(legalMoves([], 'h1', { pieces: blueAttacker, turn: 'r' }).map((m) => m.to)).not.toContain('j1')
  })
})

describe('specials with three players', () => {
  it('Ice Mage freezes an enemy for two of its turns, whichever opponent it is', () => {
    const pieces = [K('r', 'h1'), P('r', 'b', 'e5', 'iceMage'), K('b', 'a7'), P('b', 'n', 'g7'), K('y', 'g14'), P('y', 'n', 'g13')]
    const setup = bare(pieces, 'r')
    const options = legalAbilities([], 'e5', setup)
    expect(options.map((a) => a.picks[0])).toEqual(['g7'])
    const act: Action[] = [{ from: 'e5', picks: ['g7'] }]
    const s = snapshot(act, setup)
    expect(s.effects.find((e) => e.type === 'frozen')).toMatchObject({ owner: 'b', turns: 2 })
    expect(legalMoves(act, 'g7', setup)).toEqual([])
  })
  it('Teleporter rescues the King from a check by either opponent', () => {
    const pieces = [K('r', 'h1'), P('r', 'p', 'e5', 'teleporter'), K('b', 'a7'), P('b', 'r', 'h9'), K('y', 'g14')]
    const setup = bare(pieces, 'r')
    expect(legalAbilities([], 'e5', setup).map((a) => a.picks)).toEqual([['h1']])
    const s = snapshot([{ from: 'e5', picks: ['h1'] }], setup)
    expect(at(s.pieces, 'e5')).toMatchObject({ type: 'k' })
  })
  it('Dark Rook castles with a Stone Wall that keeps out both opponents', () => {
    const pieces = [K('b', 'a7'), P('b', 'r', 'a4', 'sacreficer'), K('r', 'h1'), K('y', 'g14')]
    const setup: Setup = { pieces, turn: 'b', castling: ['bK'] }
    const action = legalStoneWallCastle([], 'a4', setup)
    expect(action).toMatchObject({ from: 'a7', to: 'a5', rook: 'a4' })
    const s = snapshot([action!], setup)
    expect(s.effects.find((e) => e.type === 'stoneWall')).toMatchObject({ owner: 'b', turns: 3 })
    expect(s.history[0].text).toBe('O-O (Stone Wall)')
  })
  it('a Guardian sacrifices itself for a piece of its own colour, whoever attacks', () => {
    const pieces = [K('r', 'h1'), P('r', 'p', 'h2', 'guardian'), P('r', 'n', 'g3'), K('b', 'a7'), P('b', 'r', 'g8'), K('y', 'g14')]
    const s = snapshot([{ from: 'g8', to: 'g3' }], bare(pieces, 'b'))
    expect(s.events[0]).toMatch(/Guardian on h2 sacrificed itself to save g3/)
    expect(at(s.pieces, 'g3')).toMatchObject({ type: 'n', color: 'r' })
  })
})

describe('whole games', () => {
  it('a long random game with every special stays consistent and quick enough', () => {
    let seed = 987654
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n }
    const demo = armiesToSetup3({
      r: ['sacreficer', 'shadowHorse', 'iceMage', 'dragon', 'king', 'wizard', 'iceHorse', 'rook', 'pawn', 'pawn', 'pawn', 'teleporter', 'guardian', 'bomber', 'pawn', 'pawn'],
      b: ['rook', 'knight', 'bishop', 'queen', 'king', 'phoenix', 'knight', 'sacreficer', ...Array<string>(8).fill('pawn')],
      y: ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook', ...Array<string>(8).fill('pawn')],
    })
    let actions: Action[] = []
    const started = Date.now()
    for (let i = 0; i < 260; i++) {
      const s = snapshot(actions, demo)
      if (s.result) break
      const mine = s.pieces.filter((p) => p.color === s.turn)
      const moves: Action[] = mine.flatMap((p) => legalMoves(actions, p.square, demo))
      const abilities: Action[] = mine.flatMap((p) => legalAbilities(actions, p.square, demo))
      const options = moves.length && rnd(10) < 9 ? moves : [...moves, ...abilities]
      expect(options.length).toBeGreaterThan(0)
      actions = [...actions, options[rnd(options.length)]]
    }
    const end = snapshot(actions, demo)
    expect(end.pieces.filter((p) => p.type === 'k').length).toBe(end.active.length)
    expect(end.active.length + end.out.length).toBe(3)
    // Replaying the list from scratch gives the same game as the incremental result.
    expect(snapshot([...actions], { ...demo }).history).toEqual(end.history)
    console.log('random game:', actions.length, 'actions,', Date.now() - started, 'ms, out:', JSON.stringify(end.out))
  }, 120000)
})

describe('four players', () => {
  const four = { players: ['r', 'b', 'y', 'g'] as Player[] }
  it('adds a green army on the right, rotated like the others', () => {
    const s = snapshot([], four)
    expect(s.pieces).toHaveLength(64)
    expect(s.seats).toEqual(['r', 'b', 'y', 'g'])
    expect(at(s.pieces, 'n8')).toMatchObject({ color: 'g', type: 'k' })
    expect(at(s.pieces, 'n7')).toMatchObject({ color: 'g', type: 'q' })
    expect(at(s.pieces, 'm4')).toMatchObject({ color: 'g', type: 'p' })
    for (const p of s.pieces) expect(rankOf(p.color, p.square)).toBe(p.type === 'p' ? 1 : 0)
    expect(movesOf([], { ...four, turn: 'g' })).toHaveLength(20)
  })
  it('plays in the order red, blue, yellow, green and skips eliminated players', () => {
    const a: Action[] = [{ from: 'e2', to: 'e3' }, { from: 'b5', to: 'c5' }, { from: 'e13', to: 'e12' }, { from: 'm5', to: 'l5' }]
    expect(snapshot(a, four).history.map((h) => h.color)).toEqual(['r', 'b', 'y', 'g'])
    expect(snapshot(a, four).turn).toBe('r')
    const s = snapshot([{ from: 'e2', to: 'e3' }, { resign: true }], four) // blue resigns on its own turn
    expect(s.active).toEqual(['r', 'y', 'g'])
    expect(s.turn).toBe('y')
    const t = snapshot([{ resign: true, player: 'g' }], four) // green resigns out of turn; red is still to move
    expect(t.active).toEqual(['r', 'b', 'y'])
    expect(t.turn).toBe('r')
    expect(t.out).toEqual([{ color: 'g', reason: 'resignation' }])
    expect(t.pieces.some((p) => p.color === 'g')).toBe(false)
    expect(() => snapshot([{ resign: true, player: 'g' }, { resign: true, player: 'g' }], four)).toThrow()
  })
  it('green pawns move left and promote on file d, and green castles towards its own right', () => {
    const pieces = [K('r', 'h1'), K('b', 'a7'), K('y', 'g14'), K('g', 'n8'), P('g', 'p', 'e9'), P('g', 'r', 'n11')]
    expect(legalMoves([], 'e9', { pieces, turn: 'g' }).map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r'])
    const castle = legalMoves([], 'n8', { pieces: [...pieces.filter((p) => p.square !== 'n11'), P('g', 'r', 'n11')], turn: 'g' }).map((m) => m.to)
    expect(castle).toContain('n10')
  })
  it('last player standing among four wins', () => {
    const s = snapshot([{ resign: true }, { resign: true }, { resign: true }], four)
    expect(s.result).toEqual({ winner: 'g', reason: 'last player standing' })
  })
})

describe('the no-progress draw', () => {
  const pieces = [
    { color: 'r', type: 'k', square: 'g1' }, { color: 'r', type: 'r', square: 'e1' },
    { color: 'b', type: 'k', square: 'a8' }, { color: 'b', type: 'r', square: 'a6' },
    { color: 'y', type: 'k', square: 'g14' }, { color: 'y', type: 'r', square: 'e14' },
  ] as const
  const setup = { pieces: [...pieces] }
  const shuffle = [['e1', 'f1'], ['a6', 'a5'], ['e14', 'f14'], ['f1', 'e1'], ['a5', 'a6'], ['f14', 'e14']].map(([from, to]) => ({ from, to }))

  it('does not end the game the moment a player leaves, even if many quiet moves were played', () => {
    // 108 quiet plies: more than the limit for two players (100), less than the limit for three (150).
    const quiet = Array.from({ length: 18 }, () => shuffle).flat()
    expect(snapshot(quiet, setup).result).toBeUndefined()
    const after = snapshot([...quiet, { resign: true }], setup)
    expect(after.active).toEqual(['b', 'y'])
    expect(after.result).toBeUndefined()
  })
})
