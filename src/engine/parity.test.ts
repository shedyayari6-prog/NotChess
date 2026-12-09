import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { legalMoves, snapshot } from './notchess'
import type { Move } from './types'

it('matches chess.js over random classic games', () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let game = 0; game < 8; game++) {
    const chess = new Chess()
    const moves: Move[] = []
    while (moves.length < 60 && !chess.isGameOver()) {
      const all = chess.moves({ verbose: true })
      const from = all[random(all.length)].from
      const expected = all.filter((m) => m.from === from).map((m) => m.to + (m.promotion ?? '')).sort()
      expect(legalMoves(moves, from).map((m) => m.to + (m.promotion ?? '')).sort()).toEqual(expected)
      const options = all.filter((m) => m.captured || m.promotion || m.san.startsWith('O'))
      const pool = options.length && random(2) ? options : all
      const m = pool[random(pool.length)]
      chess.move(m)
      moves.push({ from: m.from, to: m.to, promotion: m.promotion as Move['promotion'] })
    }
    expect(snapshot(moves).history).toEqual(chess.history())
  }
}, 60_000)
