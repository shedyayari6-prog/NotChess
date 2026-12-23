// Game-state integration: turn flow, King safety, results and notation.
import { abilityTargets, useAbility } from './abilities'
import { AROUND, attacked, frozenSquare, has, inCheck, moverAt, offset, other, pieceAt, reach, type State } from './board'
import { PIECES } from './pieces'
import type { Action, Color, Move, Piece, PieceType, Promotion, Result, Setup, Snapshot, Square, StoneWallAction } from './types'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTIONS: Promotion[] = ['q', 'r', 'b', 'n']

function create(setup: Setup = {}): State {
  const { fen = START, specials = {} } = typeof setup === 'string' ? { fen: setup } : setup
  const [placement, turn, castling, ep, half] = fen.split(' ')
  const pieces: Piece[] = placement.split('/').flatMap((row, y) => {
    let x = 0
    return [...row].flatMap((c) => {
      if (/\d/.test(c)) { x += Number(c); return [] }
      const square = 'abcdefgh'[x++] + (8 - y)
      const type = c.toLowerCase() as PieceType
      const kind = specials[square]
      const special = kind && PIECES[kind].class === type ? kind : undefined
      return [{ id: square, home: square, square, type, color: c === type ? 'b' : 'w', special } as Piece]
    })
  })
  return { pieces, turn: turn as Color, castling, ep: ep === '-' ? undefined : ep, half: Number(half), ply: 0, effects: [], events: [] }
}

const clone = (s: State): State => ({ ...s, pieces: s.pieces.map((p) => ({ ...p })), effects: s.effects.map((e) => ({ ...e })), events: [] })
const isStoneWallAction = (a: Action): a is StoneWallAction => 'stoneWall' in a
function wallSquares(center: Square): Square[] {
  const squares: Square[] = []
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const square = offset(center, dx, dy)
    if (square) squares.push(square)
  }
  return squares
}

function castles(s: State, king: Piece): Square[] {
  const rank = king.color === 'w' ? '1' : '8', foe = other(king.color)
  if (king.type !== 'k' || king.square !== 'e' + rank || inCheck(s, king.color)) return []
  return ([['K', 'h', 'fg', 'f', 'g'], ['Q', 'a', 'bcd', 'd', 'c']] as const).flatMap(([right, file, empty, cross, to]) => {
    const rook = pieceAt(s, file + rank)
    const ok = s.castling.includes(king.color === 'w' ? right : right.toLowerCase())
      && rook?.type === 'r' && rook.color === king.color && !has(s, rook, 'frozen')
      && (right === 'K' ? ['g' + rank, 'f' + rank] : ['b' + rank, 'c' + rank, 'd' + rank]).every((sq) => !frozenSquare(s, sq, rook))
      && [...empty].every((f) => !pieceAt(s, f + rank)) && !attacked(s, cross + rank, foe)
    return ok ? [to + rank] : []
  })
}

function knightTrail(from: Square, to: Square): Square[] {
  const dx = to.charCodeAt(0) - from.charCodeAt(0), dy = Number(to[1]) - Number(from[1])
  if (Math.abs(dx) === 1 && Math.abs(dy) === 2)
    return [offset(from, 0, Math.sign(dy))!, offset(from, 0, 2 * Math.sign(dy))!]
  if (Math.abs(dx) === 2 && Math.abs(dy) === 1)
    return [offset(from, Math.sign(dx), 0)!, offset(from, 2 * Math.sign(dx), 0)!]
  return []
}

/** Board change only (no turn hand-over). Returns what was captured or intercepted. */
function execute(s: State, a: Action) {
  const n = clone(s)
  const p = moverAt(n, a.from)!
  let captured: Piece[] = [], captureForNotation: Piece | undefined, guarded = false, pawnOrCapture = false
  const pendingShadow = n.effects.find((e) => e.type === 'shadowEscape' && e.owner === s.turn)
  if (pendingShadow) {
    const shadow = n.pieces.find((q) => q.id === pendingShadow.pieceId)
    n.effects = n.effects.filter((e) => e !== pendingShadow)
    if (shadow && shadow.id === p.id) {
      shadow.hidden = false
    } else if (shadow) {
      n.pieces = n.pieces.filter((q) => q !== shadow)
      n.effects = n.effects.filter((e) => e.pieceId !== shadow.id)
      n.events.push('Shadow Horse was eliminated because it did not escape this turn.')
    }
  }
  if (a.picks) {
    useAbility(n, p, a.picks)
  } else {
    pawnOrCapture = p.type === 'p'
    const victimAt = p.type === 'p' && a.to === s.ep ? a.to[0] + a.from[1] : a.to
    const victim = pieceAt(n, victimAt)
    const guard = victim && victim.type !== 'k' && n.pieces.find((g) => g.color === victim.color && g !== victim
      && g.special && PIECES[g.special].intercepts && !has(n, g, 'frozen')
      && AROUND.some(([x, y]) => offset(g.square, x, y) === victim.square)
      && !inCheck({ ...n, pieces: n.pieces.filter((q) => q !== g) }, g.color))
    const bomberCapture = !guard && victim?.special === 'bomber' && p.type !== 'k'
    // While Shadow Escape is cooling down, the horse is captured like any other piece.
    const shadowEscape = !guard && victim?.special === 'shadowHorse' && p.type !== 'k' && !has(n, victim, 'cooldown')
    n.ep = undefined
    if (guard) {
      n.pieces = n.pieces.filter((q) => q !== guard)
      n.events.push(`Guardian on ${guard.square} sacrificed itself to save ${victim.square}.`)
      guarded = pawnOrCapture = true
    } else {
      if (victim) {
        captureForNotation = victim
        pawnOrCapture = true
        if (shadowEscape) {
          victim.hidden = true
          n.effects.push({ id: `shadow-${victim.id}-${n.ply}`, pieceId: victim.id, type: 'shadowEscape', owner: victim.color, created: n.ply, turns: 1, expires: 'turnEnd' })
          n.effects.push({ id: `cooldown-${victim.id}-${n.ply}`, pieceId: victim.id, type: 'cooldown', owner: victim.color, created: n.ply, turns: PIECES.shadowHorse.cooldown!, expires: 'turnStart' })
          n.events.push('Shadow Horse escaped into the shadows. Move it next turn or lose it.')
        } else if (bomberCapture) {
          captured.push(victim)
          captured.push(p)
          n.pieces = n.pieces.filter((q) => q !== victim && q !== p)
          n.effects = n.effects.filter((e) => e.pieceId !== victim.id && e.pieceId !== p.id)
          n.events.push("The Bomber's Deadly Payload removed both pieces.")
        } else {
          captured.push(victim)
          n.pieces = n.pieces.filter((q) => q !== victim)
          n.effects = n.effects.filter((e) => e.pieceId !== victim.id)
          const wait = victim.special && PIECES[victim.special].reviveAfter
          if (wait && !victim.reborn) {
            n.effects.push({ id: `resurrect-${victim.id}`, pieceId: victim.id, type: 'resurrect', owner: victim.color, created: n.ply, turns: wait, expires: 'turnStart', piece: victim })
            n.events.push(`Phoenix captured. It may rise again on ${victim.home}.`)
          }
        }
      }
      if (p.type === 'p' && Math.abs(+a.to[1] - +a.from[1]) === 2) n.ep = a.from[0] + (+a.from[1] + +a.to[1]) / 2
      if (!bomberCapture && p.type === 'k' && Math.abs(a.to.charCodeAt(0) - a.from.charCodeAt(0)) === 2) {
        const short = a.to[0] === 'g'
        const rook = pieceAt(n, (short ? 'h' : 'a') + a.to[1])!
        rook.square = (short ? 'f' : 'd') + a.to[1]
        if (isStoneWallAction(a)) {
          n.effects.push({
            id: `stone-wall-${p.id}-${n.ply}`, pieceId: p.id, type: 'stoneWall', owner: p.color,
            created: n.ply, turns: 3, expires: 'turnEnd', squares: wallSquares(a.to),
          })
          n.events.push('The Dark Rook raised a Stone Wall for 3 full rounds.')
        }
      }
      if (!bomberCapture) {
        p.square = a.to
        if (a.promotion) { p.type = a.promotion; p.special = undefined }
      }
      if (!bomberCapture && !shadowEscape && !guard && p.special === 'iceHorse') {
        const squares = knightTrail(a.from, a.to)
        if (squares.length) {
          n.effects.push({ id: `ice-trail-${p.id}-${n.ply}`, pieceId: p.id, type: 'iceTrail', owner: p.color, created: n.ply, turns: 1, expires: 'turnStart', squares })
          for (const square of squares) {
            const target = pieceAt(n, square)
            if (target && target.color !== p.color && target.type !== 'k' && !has(n, target, 'frozen'))
              n.effects.push({ id: `frozen-${target.id}-${n.ply}`, pieceId: target.id, type: 'frozen', owner: target.color, created: n.ply, turns: 1, expires: 'turnEnd' })
          }
        }
      }
    }
  }
  // Rights disappear once the king or rook is no longer where it started.
  n.castling = [...n.castling].filter((c) => {
    const rank = c === c.toUpperCase() ? '1' : '8'
    const home = (sq: Square, t: PieceType) => pieceAt(n, sq)?.type === t
    return home('e' + rank, 'k') && home((c.toLowerCase() === 'k' ? 'h' : 'a') + rank, 'r')
  }).join('') || '-'
  if (a.picks) n.ep = undefined
  n.half = pawnOrCapture ? 0 : n.half + 1
  return { n, captured, captureForNotation, guarded }
}

const safe = (s: State, a: Action) => !inCheck(execute(s, a).n, s.turn)

function movesFrom(s: State, from: Square): Move[] {
  const p = moverAt(s, from)
  if (!p || p.color !== s.turn || has(s, p, 'frozen')) return []
  return [...reach(s, p), ...castles(s, p)]
    .flatMap((to) => p.type === 'p' && (to[1] === '1' && p.color === 'b' || to[1] === '8' && p.color === 'w')
      ? PROMOTIONS.map((promotion) => ({ from, to, promotion })) : [{ from, to } as Move])
    .filter((m) => !(['bomber', 'shadowHorse', 'iceHorse'].includes(p.special ?? '') && pieceAt(s, m.to)?.type === 'k') && safe(s, m))
}
function abilitiesFrom(s: State, from: Square) {
  const p = pieceAt(s, from)
  if (!p || p.color !== s.turn) return []
  return abilityTargets(s, p).map((picks) => ({ from, picks })).filter((a) => safe(s, a))
}

const stuck = (s: State) => !s.pieces.some((p) => p.color === s.turn
  && (movesFrom(s, p.square).length || abilitiesFrom(s, p.square).length))

function tick(s: State, color: Color, when: 'turnStart' | 'turnEnd') {
  for (const e of s.effects) {
    const tickingColor = e.type === 'stoneWall' ? other(e.owner) : e.owner
    if (tickingColor === color && e.expires === when) e.turns--
  }
  const done = s.effects.filter((e) => e.turns <= 0)
  s.effects = s.effects.filter((e) => e.turns > 0)
  return done
}

/** Hand the turn over. Cooldowns N are ready at the owner's Nth following turn start. */
function endTurn(s: State) {
  tick(s, s.turn, 'turnEnd')
  s.turn = other(s.turn)
  s.ply++
  const due = tick(s, s.turn, 'turnStart').filter((e) => e.type === 'resurrect')
  if (!due.length || (inCheck(s, s.turn) && stuck(s))) return // no revival after checkmate
  for (const { piece } of due) {
    const back: Piece = { ...piece!, square: piece!.home!, reborn: true }
    const next = { ...s, pieces: [...s.pieces, back] }
    const ok = !pieceAt(s, back.square) && !inCheck(next, other(s.turn))
    if (ok) s.pieces.push(back)
    s.events.push(ok ? `Phoenix rose again on ${back.square}.` : `Phoenix is lost: it cannot return to ${back.square}.`)
  }
}

function notation(s: State, a: Action, n: State, guarded: boolean, captured: Piece[] = [], captureForNotation?: Piece) {
  const p = moverAt(s, a.from)!
  if (isStoneWallAction(a)) return `${a.to[0] === 'g' ? 'O-O' : 'O-O-O'} (Stone Wall)`
  if (a.picks) return `${PIECES[p.special!].ability}: ${a.picks.join('-')}`
  if (p.type === 'k' && Math.abs(a.to.charCodeAt(0) - a.from.charCodeAt(0)) === 2) return a.to[0] === 'g' ? 'O-O' : 'O-O-O'
  const takes = captured.length > 0 || guarded || Boolean(captureForNotation)
  let text = p.type === 'p' ? (takes ? a.from[0] : '') : p.type.toUpperCase()
  if (p.type !== 'p') {
    const rivals = s.pieces.filter((q) => q !== p && q.type === p.type && q.color === p.color && movesFrom(s, q.square).some((m) => m.to === a.to))
    if (rivals.length) text += !rivals.some((q) => q.square[0] === a.from[0]) ? a.from[0] : !rivals.some((q) => q.square[1] === a.from[1]) ? a.from[1] : a.from
  }
  text += (takes ? 'x' : '') + a.to + (a.promotion && !guarded ? '=' + a.promotion.toUpperCase() : '')
  return text + (guarded ? ' (guarded)' : '') + (inCheck(n, n.turn) ? (stuck(n) ? '#' : '+') : '')
}

function key(s: State) {
  const ep = s.ep && s.pieces.some((p) => p.color === s.turn && p.type === 'p' && movesFrom(s, p.square).some((m) => m.to === s.ep)) ? s.ep : ''
  return [s.pieces.map((p) => p.color + p.type + p.square + (p.special ?? '') + (p.reborn ?? '') + (p.hidden ?? '')).sort(), s.turn, s.castling, ep,
    s.effects.map((e) => e.type + e.pieceId + e.turns + (e.squares?.join('') ?? '')).sort()].join('|')
}

function insufficient(s: State) {
  if (s.effects.length || s.pieces.some((p) => p.special)) return false
  const rest = s.pieces.filter((p) => p.type !== 'k')
  const shade = (p: Piece) => (p.square.charCodeAt(0) + +p.square[1]) % 2
  return !rest.length || (rest.length === 1 && 'nb'.includes(rest[0].type)) || rest.every((p) => p.type === 'b' && shade(p) === shade(rest[0]))
}

const replays = new WeakMap<Action[], { n: number; setup?: Setup; out: ReturnType<typeof replayUncached> }>()
function replay(actions: Action[], setup?: Setup) {
  const hit = replays.get(actions)
  if (hit && hit.setup === setup && hit.n === actions.length) return hit.out
  const out = replayUncached(actions, setup)
  replays.set(actions, { n: actions.length, setup, out })
  return out
}

function replayUncached(actions: Action[], setup?: Setup) {
  let s = create(setup)
  const history: string[] = [], captured: Snapshot['captured'] = { w: [], b: [] }
  const seen = new Map([[key(s), 1]])
  let lastMove: Snapshot['lastMove'], affected: Square[] = []
  for (const a of actions) {
    const legal = isStoneWallAction(a)
      ? validStoneWallCastle(s, a) && safe(s, a)
      : a.picks
        ? abilitiesFrom(s, a.from).some((o) => o.picks.join() === a.picks.join())
        : movesFrom(s, a.from).some((m) => m.to === a.to && m.promotion === a.promotion)
    if (!legal) throw new Error('Illegal action')
    const done = execute(s, a)
    endTurn(done.n)
    history.push(notation(s, a, done.n, done.guarded, done.captured, done.captureForNotation))
    for (const piece of done.captured) captured[piece.color].push(piece.type)
    affected = isStoneWallAction(a) ? wallSquares(a.to) : a.picks ? [a.from, ...a.picks] : []
    lastMove = a.picks ? undefined : { from: a.from, to: a.to, captured: done.captureForNotation?.type ?? done.captured[0]?.type }
    s = done.n
    seen.set(key(s), (seen.get(key(s)) ?? 0) + 1)
  }
  return { s, history, captured, lastMove, affected, repeats: seen.get(key(s))! }
}

export function snapshot(actions: Action[], setup?: Setup): Snapshot {
  const { s, repeats, ...rest } = replay(actions, setup)
  const check = inCheck(s, s.turn)
  const result: Result | undefined = stuck(s)
    ? check ? { winner: other(s.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' }
    : insufficient(s) ? { winner: null, reason: 'insufficient material' }
    : repeats >= 5 ? { winner: null, reason: 'fivefold repetition' }
    : s.half >= 150 ? { winner: null, reason: 'seventy-five-move rule' } : undefined
  const claim = result ? undefined : repeats >= 3 ? 'threefold repetition' : s.half >= 100 ? 'fifty-move rule' : undefined
  return { ...rest, pieces: s.pieces, turn: s.turn, effects: s.effects, events: s.events, inCheck: check, result, claim }
}

export function legalMoves(actions: Action[], from: Square, setup?: Setup) {
  if (snapshot(actions, setup).result) return []
  return movesFrom(replay(actions, setup).s, from)
}
export function legalAbilities(actions: Action[], from: Square, setup?: Setup) {
  if (snapshot(actions, setup).result) return []
  return abilitiesFrom(replay(actions, setup).s, from)
}

function validStoneWallCastle(s: State, a: StoneWallAction) {
  const king = pieceAt(s, a.from)
  if (!king || king.type !== 'k' || king.color !== s.turn) return false
  const rank = king.color === 'w' ? '1' : '8'
  if (king.square !== 'e' + rank || (a.to !== 'g' + rank && a.to !== 'c' + rank)) return false
  const rookSquare = (a.to[0] === 'g' ? 'h' : 'a') + rank
  const rook = pieceAt(s, rookSquare)
  if (a.rook !== rookSquare || rook?.color !== king.color || rook.special !== 'sacreficer') return false
  if (!movesFrom(s, king.square).some((move) => move.to === a.to)) return false
  const sanctuary = wallSquares(a.to)
  return !s.pieces.some((piece) => !piece.hidden && piece.color !== king.color && sanctuary.includes(piece.square))
}

export function legalStoneWallCastle(actions: Action[], rookFrom: Square, setup?: Setup): StoneWallAction | undefined {
  if (snapshot(actions, setup).result) return
  return stoneWallFrom(replay(actions, setup).s, rookFrom)
}

function stoneWallFrom(s: State, rookFrom: Square): StoneWallAction | undefined {
  const rook = pieceAt(s, rookFrom)
  if (!rook || rook.special !== 'sacreficer' || rook.color !== s.turn || has(s, rook, 'frozen')) return
  const rank = rook.color === 'w' ? '1' : '8'
  if (rook.square !== 'h' + rank && rook.square !== 'a' + rank) return
  const kingSquare = 'e' + rank
  const destination = (rook.square[0] === 'h' ? 'g' : 'c') + rank
  const action: StoneWallAction = {
    from: kingSquare, to: destination, rook: rook.square, stoneWall: true,
  }
  return validStoneWallCastle(s, action) && safe(s, action) ? action : undefined
}

/** Every legal action for the side to move (moves, abilities and the Dark Rook castle), replaying the game once. */
export function legalActions(actions: Action[], setup?: Setup): Action[] {
  if (snapshot(actions, setup).result) return []
  const { s } = replay(actions, setup)
  const squares = [...new Set(s.pieces.filter((p) => p.color === s.turn).map((p) => p.square))]
  return squares.flatMap((sq) => {
    const wall = stoneWallFrom(s, sq)
    return [...movesFrom(s, sq), ...abilitiesFrom(s, sq), ...(wall ? [wall] : [])]
  })
}

// --- Search support (bots): walk positions without replaying the whole game at every step. ---
export type Position = State
export const positionOf = (actions: Action[], setup?: Setup): Position => replay(actions, setup).s
export const positionInCheck = (s: Position) => inCheck(s, s.turn)

/** Every legal action for the side to move in a position. */
export function actionsIn(s: Position): Action[] {
  const squares = [...new Set(s.pieces.filter((p) => p.color === s.turn).map((p) => p.square))]
  return squares.flatMap((sq) => {
    const wall = stoneWallFrom(s, sq)
    return [...movesFrom(s, sq), ...abilitiesFrom(s, sq), ...(wall ? [wall] : [])]
  })
}

/** The position after a legal action. The given position is not changed. */
export function play(s: Position, a: Action): Position {
  const { n } = execute(s, a)
  endTurn(n)
  return n
}
