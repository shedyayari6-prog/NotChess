// Game-state integration: turn flow, King safety, results and notation.
import { abilityTargets, useAbility } from './abilities'
import { AROUND, attacked, has, inCheck, offset, other, pieceAt, reach, type State } from './board'
import { PIECES } from './pieces'
import type { Action, Color, Move, Piece, PieceType, Promotion, Result, Setup, Snapshot, Square } from './types'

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

function castles(s: State, king: Piece): Square[] {
  const rank = king.color === 'w' ? '1' : '8', foe = other(king.color)
  if (king.type !== 'k' || king.square !== 'e' + rank || inCheck(s, king.color)) return []
  return ([['K', 'h', 'fg', 'f', 'g'], ['Q', 'a', 'bcd', 'd', 'c']] as const).flatMap(([right, file, empty, cross, to]) => {
    const rook = pieceAt(s, file + rank)
    const ok = s.castling.includes(king.color === 'w' ? right : right.toLowerCase())
      && rook?.type === 'r' && rook.color === king.color && !has(s, rook, 'frozen')
      && [...empty].every((f) => !pieceAt(s, f + rank)) && !attacked(s, cross + rank, foe)
    return ok ? [to + rank] : []
  })
}

/** Board change only (no turn hand-over). Returns what was captured or intercepted. */
function execute(s: State, a: Action) {
  const n = clone(s)
  const p = pieceAt(n, a.from)!
  let captured: Piece | undefined, guarded = false, pawnOrCapture = false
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
    n.ep = undefined
    if (guard) {
      n.pieces = n.pieces.filter((q) => q !== guard)
      n.events.push(`Guardian on ${guard.square} sacrificed itself to save ${victim.square}.`)
      guarded = pawnOrCapture = true
    } else {
      if (victim) {
        captured = victim
        pawnOrCapture = true
        n.pieces = n.pieces.filter((q) => q !== victim)
        n.effects = n.effects.filter((e) => e.pieceId !== victim.id)
        const wait = victim.special && PIECES[victim.special].reviveAfter
        if (wait && !victim.reborn) {
          n.effects.push({ id: `resurrect-${victim.id}`, pieceId: victim.id, type: 'resurrect', owner: victim.color, created: n.ply, turns: wait, expires: 'turnStart', piece: victim })
          n.events.push(`Phoenix captured. It may rise again on ${victim.home}.`)
        }
      }
      if (p.type === 'p' && Math.abs(+a.to[1] - +a.from[1]) === 2) n.ep = a.from[0] + (+a.from[1] + +a.to[1]) / 2
      if (p.type === 'k' && Math.abs(a.to.charCodeAt(0) - a.from.charCodeAt(0)) === 2) {
        const short = a.to[0] === 'g'
        pieceAt(n, (short ? 'h' : 'a') + a.to[1])!.square = (short ? 'f' : 'd') + a.to[1]
      }
      p.square = a.to
      if (a.promotion) { p.type = a.promotion; p.special = undefined }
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
  return { n, captured, guarded }
}

const safe = (s: State, a: Action) => !inCheck(execute(s, a).n, s.turn)

function movesFrom(s: State, from: Square): Move[] {
  const p = pieceAt(s, from)
  if (!p || p.color !== s.turn || has(s, p, 'frozen')) return []
  return [...reach(s, p), ...castles(s, p)]
    .flatMap((to) => p.type === 'p' && (to[1] === '1' && p.color === 'b' || to[1] === '8' && p.color === 'w')
      ? PROMOTIONS.map((promotion) => ({ from, to, promotion })) : [{ from, to } as Move])
    .filter((m) => safe(s, m))
}
function abilitiesFrom(s: State, from: Square) {
  const p = pieceAt(s, from)
  if (!p || p.color !== s.turn) return []
  return abilityTargets(s, p).map((picks) => ({ from, picks })).filter((a) => safe(s, a))
}
const stuck = (s: State) => !s.pieces.some((p) => p.color === s.turn && (movesFrom(s, p.square).length || abilitiesFrom(s, p.square).length))

function tick(s: State, color: Color, when: 'turnStart' | 'turnEnd') {
  for (const e of s.effects) if (e.owner === color && e.expires === when) e.turns--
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

function notation(s: State, a: Action, n: State, guarded: boolean, captured?: Piece) {
  const p = pieceAt(s, a.from)!
  if (a.picks) return `${PIECES[p.special!].ability}: ${a.picks.join('-')}`
  if (p.type === 'k' && Math.abs(a.to.charCodeAt(0) - a.from.charCodeAt(0)) === 2) return a.to[0] === 'g' ? 'O-O' : 'O-O-O'
  const takes = captured || guarded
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
  return [s.pieces.map((p) => p.color + p.type + p.square + (p.special ?? '') + (p.reborn ?? '')).sort(), s.turn, s.castling, ep,
    s.effects.map((e) => e.type + e.pieceId + e.turns).sort()].join('|')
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
    const legal = a.picks
      ? abilitiesFrom(s, a.from).some((o) => o.picks.join() === a.picks.join())
      : movesFrom(s, a.from).some((m) => m.to === a.to && m.promotion === a.promotion)
    if (!legal) throw new Error('Illegal action')
    const done = execute(s, a)
    endTurn(done.n)
    history.push(notation(s, a, done.n, done.guarded, done.captured))
    if (done.captured) captured[done.captured.color].push(done.captured.type)
    affected = a.picks ? [a.from, ...a.picks] : []
    lastMove = a.picks ? undefined : { from: a.from, to: a.to, captured: done.captured?.type }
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
