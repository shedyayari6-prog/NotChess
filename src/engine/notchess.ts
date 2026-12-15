// Game-state integration: turn flow, King safety, results and notation.
import { abilityTargets, useAbility } from './abilities'
import { AROUND, attacked, frozenSquare, has, inCheck, moverAt, offset, other, pieceAt, reach, type State } from './board'
import { PIECES } from './pieces'
import type { Action, Color, Move, Piece, PieceType, Promotion, Result, SacrificeAction, Setup, Snapshot, Square } from './types'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTIONS: Promotion[] = ['q', 'r', 'b', 'n']
const VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export const pieceValue = (type: PieceType) => VALUES[type]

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
  if ('sacrifices' in a) {
    const target = pieceAt(n, a.target)
    if (target) captured = [target]
    const removed = new Set([...a.sacrifices, a.target])
    n.pieces = n.pieces.filter((q) => !removed.has(q.square))
    const removedIds = new Set(s.pieces.filter((q) => removed.has(q.square)).map((q) => q.id))
    n.effects = n.effects.filter((e) => !removedIds.has(e.pieceId))
    pawnOrCapture = true
  } else if (a.picks) {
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
    const shadowEscape = !guard && victim?.special === 'shadowHorse' && p.type !== 'k'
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
        pieceAt(n, (short ? 'h' : 'a') + a.to[1])!.square = (short ? 'f' : 'd') + a.to[1]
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
  if ('sacrifices' in a || a.picks) n.ep = undefined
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

function canRitual(s: State, p: Piece | undefined): p is Piece {
  if (!p || p.special !== 'sacreficer' || p.color !== s.turn || has(s, p, 'frozen')) return false
  const king = s.pieces.find((q) => q.type === 'k' && q.color === p.color)
  if (!king) return false
  const distance = Math.max(Math.abs(p.square.charCodeAt(0) - king.square.charCodeAt(0)), Math.abs(+p.square[1] - +king.square[1]))
  return distance <= 4
}

function friendlySacrifices(s: State, p: Piece): Piece[] {
  return s.pieces.filter((q) => q.color === p.color && q.type !== 'k' && !q.hidden)
}

function targetsForSacrifice(s: State, a: SacrificeAction): Square[] {
  const p = pieceAt(s, a.from)
  if (!canRitual(s, p) || !Array.isArray(a.sacrifices) || a.sacrifices.length === 0
    || new Set(a.sacrifices).size !== a.sacrifices.length) return []
  const allies = a.sacrifices.map((sq) => pieceAt(s, sq))
  if (allies.some((q) => !q || q.color !== p.color || q.type === 'k')) return []
  const total = allies.reduce((sum, q) => sum + VALUES[q!.type], 0)
  return s.pieces.filter((q) => q.color !== p.color && q.type !== 'k' && total * 2 >= VALUES[q.type] * 3)
    .map((q) => q.square)
}

function hasSacrificeAction(s: State, p: Piece): boolean {
  const sacrifices = friendlySacrifices(s, p)
  const targets = s.pieces.filter((q) => q.color !== p.color && q.type !== 'k')
  if (!targets.length || !sacrifices.length) return false
  const suffix: number[] = Array(sacrifices.length + 1).fill(0)
  for (let i = sacrifices.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + VALUES[sacrifices[i].type]
  const search = (i: number, picked: Square[], total: number): boolean => {
    if (targets.some((q) => total * 2 >= VALUES[q.type] * 3)) {
      for (const target of targets) {
        if (total * 2 >= VALUES[target.type] * 3
          && safe(s, { from: p.square, sacrifices: picked, target: target.square })) return true
      }
    }
    if (i === sacrifices.length || !targets.some((q) => (total + suffix[i]) * 2 >= VALUES[q.type] * 3)) return false
    return search(i + 1, [...picked, sacrifices[i].square], total + VALUES[sacrifices[i].type])
      || search(i + 1, picked, total)
  }
  return search(0, [], 0)
}

const stuck = (s: State) => !s.pieces.some((p) => p.color === s.turn
  && (movesFrom(s, p.square).length || abilitiesFrom(s, p.square).length || canRitual(s, p) && hasSacrificeAction(s, p)))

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

function notation(s: State, a: Action, n: State, guarded: boolean, captured: Piece[] = [], captureForNotation?: Piece) {
  const p = moverAt(s, a.from)!
  if ('sacrifices' in a) return `${PIECES[p.special!].ability}: ${a.sacrifices.join('+')}->${a.target}`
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
  let lastMove: Snapshot['lastMove'], affected: Square[] = [], sacrificeEffect = false
  for (const a of actions) {
    const legal = 'sacrifices' in a
      ? targetsForSacrifice(s, a).includes(a.target) && safe(s, a)
      : a.picks
        ? abilitiesFrom(s, a.from).some((o) => o.picks.join() === a.picks.join())
        : movesFrom(s, a.from).some((m) => m.to === a.to && m.promotion === a.promotion)
    if (!legal) throw new Error('Illegal action')
    const done = execute(s, a)
    endTurn(done.n)
    history.push(notation(s, a, done.n, done.guarded, done.captured, done.captureForNotation))
    for (const piece of done.captured) captured[piece.color].push(piece.type)
    affected = 'sacrifices' in a ? [...a.sacrifices, a.target]
      : a.picks ? [a.from, ...a.picks] : []
    sacrificeEffect = 'sacrifices' in a
    lastMove = 'sacrifices' in a || a.picks ? undefined : { from: a.from, to: a.to, captured: done.captureForNotation?.type ?? done.captured[0]?.type }
    s = done.n
    seen.set(key(s), (seen.get(key(s)) ?? 0) + 1)
  }
  return { s, history, captured, lastMove, affected, sacrificeEffect, repeats: seen.get(key(s))! }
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

export function legalSacrificePieces(actions: Action[], from: Square, setup?: Setup) {
  if (snapshot(actions, setup).result) return []
  const s = replay(actions, setup).s, p = pieceAt(s, from)
  return canRitual(s, p) ? friendlySacrifices(s, p).map((q) => q.square) : []
}

export function legalSacrificeTargets(actions: Action[], from: Square, sacrifices: Square[], setup?: Setup) {
  if (snapshot(actions, setup).result) return []
  const s = replay(actions, setup).s
  const actionBase = { from, sacrifices }
  return targetsForSacrifice(s, { ...actionBase, target: '' })
    .filter((target) => safe(s, { ...actionBase, target }))
}
