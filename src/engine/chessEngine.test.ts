import { describe, expect, it } from 'vitest'
import { legalMoves, snapshot } from './notchess'
import type { Move } from './types'

const line = (s: string): Move[] =>
  s.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] as Move['promotion'] }))
const to = (from: string, moves = '', fen?: string) =>
  legalMoves(moves ? line(moves) : [], from, fen).map((m) => m.to).sort()
const play = (moves: string, fen?: string) => snapshot(line(moves), fen)
const at = (s: ReturnType<typeof snapshot>, sq: string) => s.pieces.find((p) => p.square === sq)

describe('movement', () => {
  it('sets up 32 pieces, White to move', () => {
    const s = snapshot([])
    expect([s.pieces.length, s.turn, at(s, 'd1')?.type, at(s, 'e8')?.type]).toEqual([32, 'w', 'q', 'k'])
  })
  it('pawn single and double step', () => expect(to('e2')).toEqual(['e3', 'e4']))
  it('pawn captures diagonally', () => expect(play('e2e4 d7d5 e4d5').captured.b).toEqual(['p']))
  it('knight jumps, bishop is blocked', () => {
    expect(to('b1')).toEqual(['a3', 'c3'])
    expect(to('c1')).toEqual([])
  })
  it('queen and rook slide until blocked', () => {
    expect(to('d1', 'd2d4 d7d5')).toEqual(['d2', 'd3'])
    expect(to('a1', 'a2a4 a7a5')).toEqual(['a2', 'a3'])
  })
  it('king cannot move into check; illegal and out-of-turn moves throw', () => {
    expect(to('e1', '', '4k3/8/8/8/8/8/3r4/4K3 w - - 0 1')).not.toContain('f2')
    expect(() => play('e2e5')).toThrow()
    expect(() => play('e7e5')).toThrow()
  })
})

describe('special moves', () => {
  const castle = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
  it.each([['g1', 'f1', 'O-O'], ['c1', 'd1', 'O-O-O']])('castles to %s', (k, r, san) => {
    const s = play('e1' + k, castle)
    expect([at(s, k)?.type, at(s, r)?.type, s.history[0]]).toEqual(['k', 'r', san])
  })
  it('refuses castling through or out of check', () => {
    expect(to('e1', '', '4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1')).not.toContain('g1')
    expect(to('e1', '', '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1')).not.toContain('c1')
  })
  it('en passant removes the passed pawn', () => {
    const s = play('e2e4 a7a6 e4e5 d7d5 e5d6')
    expect([at(s, 'd5'), s.pieces.length]).toEqual([undefined, 31])
  })
  it.each(['q', 'r', 'b', 'n'])('promotes to %s', (p) => {
    expect(at(play('a7a8' + p, '8/P6k/8/8/8/8/8/K7 w - - 0 1'), 'a8')?.type).toBe(p)
  })
})

describe('endings', () => {
  const shuffle = 'g1f3 g8f6 f3g1 f6g8'
  it('check', () => expect(play('e2e4 f7f6 d1h5').inCheck).toBe(true))
  it('checkmate ends the game', () => {
    const moves = 'f2f3 e7e5 g2g4 d8h4'
    expect(play(moves).result).toEqual({ winner: 'b', reason: 'checkmate' })
    expect(to('e2', moves)).toEqual([])
  })
  it('stalemate is a draw', () =>
    expect(play('c1c7', 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1').result?.reason).toBe('stalemate'))
  it('threefold is claimable, fivefold automatic', () => {
    expect(play(`${shuffle} ${shuffle}`).claim).toBe('threefold repetition')
    expect(play(Array(4).fill(shuffle).join(' ')).result?.reason).toBe('fivefold repetition')
  })
  it('fifty and seventy-five moves', () => {
    expect(play('a1a2', '4k3/8/8/8/8/8/8/R3K3 w - - 99 80').claim).toBe('fifty-move rule')
    expect(play('a1a2', '4k3/8/8/8/8/8/8/R3K3 w - - 149 90').result?.reason).toBe('seventy-five-move rule')
  })
  it('insufficient material', () =>
    expect(snapshot([], '4k3/8/8/8/8/8/8/4K3 w - - 0 1').result?.reason).toBe('insufficient material'))
})
