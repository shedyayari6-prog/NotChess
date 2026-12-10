import { Chess, type Square as CSquare } from 'chess.js'
import type { Move, Piece, Promotion, Result, Snapshot, Square } from './types'

function replay(moves: Move[], fen?: string) {
  const chess = new Chess(fen)
  for (const m of moves) chess.move(m) // throws on an illegal move
  return chess
}

export function legalMoves(moves: Move[], from: Square, fen?: string) {
  return replay(moves, fen)
    .moves({ square: from as CSquare, verbose: true })
    .map((m) => ({ to: m.to as Square, promotion: m.promotion as Promotion | undefined }))
}

// Placement, side to move, castling rights and en passant square.
const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

export function snapshot(moves: Move[], fen?: string): Snapshot {
  const chess = new Chess(fen)
  let pieces: Piece[] = chess.board().flat().flatMap((p) =>
    p ? [{ id: p.square, type: p.type, color: p.color, square: p.square }] : [])
  const captured: Snapshot['captured'] = { w: [], b: [] }
  const seen = new Map([[positionKey(chess.fen()), 1]])
  let lastMove: Snapshot['lastMove']

  for (const move of moves) {
    const m = chess.move(move)
    if (m.captured) {
      const at = m.isEnPassant() ? m.to[0] + m.from[1] : m.to
      pieces = pieces.filter((p) => p.square !== at)
      captured[m.color === 'w' ? 'b' : 'w'].push(m.captured)
    }
    const rank = m.from[1]
    pieces = pieces.map((p) => {
      if (p.square === m.from) return { ...p, square: m.to, type: m.promotion ?? p.type }
      if (m.isKingsideCastle() && p.square === 'h' + rank) return { ...p, square: 'f' + rank }
      if (m.isQueensideCastle() && p.square === 'a' + rank) return { ...p, square: 'd' + rank }
      return p
    })
    const key = positionKey(chess.fen())
    seen.set(key, (seen.get(key) ?? 0) + 1)
    lastMove = { from: m.from, to: m.to, captured: m.captured }
  }

  const repeats = seen.get(positionKey(chess.fen()))!
  const halfMoves = Number(chess.fen().split(' ')[4])
  let result: Result | undefined
  // Checkmate first: it outranks the move-count rules.
  if (chess.isCheckmate()) result = { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' }
  else if (chess.isStalemate()) result = { winner: null, reason: 'stalemate' }
  else if (chess.isInsufficientMaterial()) result = { winner: null, reason: 'insufficient material' }
  else if (repeats >= 5) result = { winner: null, reason: 'fivefold repetition' }
  else if (halfMoves >= 150) result = { winner: null, reason: 'seventy-five-move rule' }

  const claim = result ? undefined
    : repeats >= 3 ? 'threefold repetition' : halfMoves >= 100 ? 'fifty-move rule' : undefined

  return {
    pieces, turn: chess.turn(), inCheck: chess.inCheck(), effects: [], events: [], affected: [],
    history: chess.history(), lastMove, captured, result, claim,
  }
}
