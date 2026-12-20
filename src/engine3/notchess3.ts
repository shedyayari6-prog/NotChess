// Game-state integration for three players: turn flow, King safety, eliminations and the winner.
//
// Rules in short (everything else is the normal NotChess rules, specials included):
//  - Turn order red → blue → yellow. Moves are legal only if they leave your King safe from BOTH opponents.
//  - A King is never captured. A player who has no legal action on their turn is out: checkmate if in check,
//    otherwise stalemate. A player who resigns is out too. An eliminated army leaves the board.
//  - The last player standing wins. (A draw only happens if nobody can possibly win.)
//  - No en passant. Pawns promote on their 11th rank.
import { abilityTargets, useAbility } from './abilities'
import { AROUND, attackedBy, frozenSquare, has, inCheck, moverAt, pieceAt, reach, stoneWallBlocks, type State } from './board'
import { PLAYERS, PROMOTION_RANK, THREE_PLAYERS, homeSquare, nextPlayer, offset, rankOf } from './geometry'
import { PIECES } from '../engine/pieces'
import type {
  Action, Elimination, HistoryItem, Move, OutReason, Piece, PieceType, Player, Promotion, Result, Setup, Snapshot, Square, StoneWallAction,
} from './types'

const PROMOTIONS: Promotion[] = ['q', 'r', 'b', 'n']
const BACK: PieceType[] = [...'rnbqkbnr'] as PieceType[]
const KING_FILE = 4

function create(setup: Setup = {}): State {
  const { specials = {} } = setup
  const pieces: Piece[] = setup.pieces
    ? setup.pieces.map(({ color, type, square, special }) => ({ id: square, home: square, square, type, color, special }))
    : (setup.players ?? THREE_PLAYERS).flatMap((color) => Array.from({ length: 16 }, (_, pos) => {
      const square = homeSquare(color, pos % 8, pos < 8 ? 0 : 1)
      const type = pos < 8 ? BACK[pos] : 'p'
      const kind = specials[square]
      const special = kind && PIECES[kind].class === type ? kind : undefined
      return { id: square, home: square, square, type, color, special } as Piece
    }))
  const active = PLAYERS.filter((c) => pieces.some((p) => p.color === c && p.type === 'k'))
  const castling = setup.castling ?? active.flatMap((c) => [c + 'K', c + 'Q'])
  return { pieces, turn: setup.turn ?? 'r', castling, half: 0, ply: 0, effects: [], events: [], active: [...active], out: [], justOut: [] }
}

const clone = (s: State): State => ({
  ...s, pieces: s.pieces.map((p) => ({ ...p })), effects: s.effects.map((e) => ({ ...e })),
  castling: [...s.castling], active: [...s.active], out: [...s.out], events: [], justOut: [],
})
const isStoneWall = (a: Action): a is StoneWallAction => 'stoneWall' in a
const isResign = (a: Action): a is { resign: true; player?: Player } => 'resign' in a
function wallSquares(center: Square): Square[] {
  const squares: Square[] = []
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const square = offset(center, dx, dy)
    if (square) squares.push(square)
  }
  return squares
}

const castleSides = (c: Player) => [
  { right: 'K', rook: homeSquare(c, 7, 0), rookTo: homeSquare(c, 5, 0), to: homeSquare(c, 6, 0), cross: homeSquare(c, 5, 0), empty: [5, 6], rookPath: [6, 5] },
  { right: 'Q', rook: homeSquare(c, 0, 0), rookTo: homeSquare(c, 3, 0), to: homeSquare(c, 2, 0), cross: homeSquare(c, 3, 0), empty: [1, 2, 3], rookPath: [1, 2, 3] },
]
function castles(s: State, king: Piece): Square[] {
  const c = king.color
  if (king.type !== 'k' || king.square !== homeSquare(c, KING_FILE, 0) || inCheck(s, c)) return []
  return castleSides(c).flatMap(({ right, rook: rookAt, to, cross, empty, rookPath, rookTo }) => {
    const rook = pieceAt(s, rookAt)
    const ok = s.castling.includes(c + right) && rook?.type === 'r' && rook.color === c && !has(s, rook, 'frozen')
      && rookPath.every((i) => !frozenSquare(s, homeSquare(c, i, 0), rook))
      && empty.every((i) => !pieceAt(s, homeSquare(c, i, 0))) && !attackedBy(s, cross, c)
      && !stoneWallBlocks(s, to, c) && !stoneWallBlocks(s, rookTo, c)
    return ok ? [to] : []
  })
}

function knightTrail(from: Square, to: Square): Square[] {
  const [fx, fy] = [from.charCodeAt(0), Number(from.slice(1))], [tx, ty] = [to.charCodeAt(0), Number(to.slice(1))]
  const dx = tx - fx, dy = ty - fy
  const squares = Math.abs(dx) === 1 && Math.abs(dy) === 2
    ? [offset(from, 0, Math.sign(dy)), offset(from, 0, 2 * Math.sign(dy))]
    : Math.abs(dx) === 2 && Math.abs(dy) === 1 ? [offset(from, Math.sign(dx), 0), offset(from, 2 * Math.sign(dx), 0)] : []
  return squares.filter((q): q is Square => !!q) // a leap may cross a cut corner
}

function eliminate(s: State, c: Player, reason: OutReason) {
  s.pieces = s.pieces.filter((p) => p.color !== c)
  s.effects = s.effects.filter((e) => e.owner !== c)
  s.castling = s.castling.filter((r) => r[0] !== c)
  s.active = s.active.filter((a) => a !== c)
  // Someone leaving is progress. Without this, the no-progress limit (50 plies per player still in) would drop
  // below the quiet plies already played and end the game as a draw the moment a player is out.
  s.half = 0
  const gone: Elimination = { color: c, reason }
  s.out.push(gone)
  s.justOut.push(gone)
}

/** Board change only (no turn hand-over). Returns what was captured or intercepted. */
function execute(s: State, a: Exclude<Action, { resign: true }>) {
  const n = clone(s)
  const p = moverAt(n, a.from)!
  const captured: Piece[] = []
  let captureForNotation: Piece | undefined, guarded = false, pawnOrCapture = false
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
    const victim = pieceAt(n, a.to)
    const guard = victim && victim.type !== 'k' && n.pieces.find((g) => g.color === victim.color && g !== victim
      && g.special && PIECES[g.special].intercepts && !has(n, g, 'frozen')
      && AROUND.some(([x, y]) => offset(g.square, x, y) === victim.square)
      && !inCheck({ ...n, pieces: n.pieces.filter((q) => q !== g) }, g.color))
    const bomberCapture = !guard && victim?.special === 'bomber' && p.type !== 'k'
    // While Shadow Escape is cooling down, the horse is captured like any other piece.
    const shadowEscape = !guard && victim?.special === 'shadowHorse' && p.type !== 'k' && !has(n, victim, 'cooldown')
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
          captured.push(victim, p)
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
      const side = p.type === 'k' ? castleSides(p.color).find((c) => c.to === a.to && a.from === homeSquare(p.color, KING_FILE, 0)) : undefined
      if (!bomberCapture && side) {
        const rook = pieceAt(n, side.rook)!
        rook.square = side.rookTo
        if (isStoneWall(a)) {
          n.effects.push({
            id: `stone-wall-${p.id}-${n.ply}`, pieceId: p.id, type: 'stoneWall', owner: p.color,
            created: n.ply, turns: 3, expires: 'turnStart', squares: wallSquares(a.to),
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
  n.castling = n.castling.filter((r) => {
    const c = r[0] as Player, side = castleSides(c).find((x) => x.right === r[1])!
    const king = pieceAt(n, homeSquare(c, KING_FILE, 0)), rook = pieceAt(n, side.rook)
    return king?.type === 'k' && king.color === c && rook?.type === 'r' && rook.color === c
  })
  n.half = pawnOrCapture ? 0 : n.half + 1
  return { n, captured, captureForNotation, guarded }
}

type Play = Exclude<Action, { resign: true }>
const safe = (s: State, a: Play) => !inCheck(execute(s, a).n, s.turn)

function movesFrom(s: State, from: Square): Move[] {
  const p = moverAt(s, from)
  if (!p || p.color !== s.turn || has(s, p, 'frozen')) return []
  return [...reach(s, p), ...castles(s, p)]
    .flatMap((to) => p.type === 'p' && rankOf(p.color, to) === PROMOTION_RANK
      ? PROMOTIONS.map((promotion) => ({ from, to, promotion })) : [{ from, to } as Move])
    .filter((m) => safe(s, m))
}
function abilitiesFrom(s: State, from: Square) {
  const p = pieceAt(s, from)
  if (!p || p.color !== s.turn) return []
  return abilityTargets(s, p).map((picks) => ({ from, picks })).filter((a) => safe(s, a))
}

const stuck = (s: State) => !s.pieces.some((p) => p.color === s.turn
  && (movesFrom(s, p.square).length || abilitiesFrom(s, p.square).length))

function tick(s: State, color: Player, when: 'turnStart' | 'turnEnd') {
  for (const e of s.effects) if (e.owner === color && e.expires === when) e.turns--
  const done = s.effects.filter((e) => e.turns <= 0)
  s.effects = s.effects.filter((e) => e.turns > 0)
  return done
}

/** Gives the turn to the next player who can still play; players with no legal action on arrival are out. */
function advance(s: State) {
  for (let guard = 0; guard < PLAYERS.length; guard++) {
    if (s.active.length <= 1) return
    do s.turn = nextPlayer(s.turn); while (!s.active.includes(s.turn))
    s.ply++
    const due = tick(s, s.turn, 'turnStart').filter((e) => e.type === 'resurrect')
    if (stuck(s)) {
      eliminate(s, s.turn, inCheck(s, s.turn) ? 'checkmate' : 'stalemate')
      continue
    }
    for (const { piece } of due) {
      const back: Piece = { ...piece!, square: piece!.home!, reborn: true }
      const next = { ...s, pieces: [...s.pieces, back] }
      const ok = !pieceAt(s, back.square) && !s.active.some((c) => c !== s.turn && inCheck(next, c))
      if (ok) s.pieces.push(back)
      s.events.push(ok ? `Phoenix rose again on ${back.square}.` : `Phoenix is lost: it cannot return to ${back.square}.`)
    }
    return
  }
}
function endTurn(s: State) {
  tick(s, s.turn, 'turnEnd')
  advance(s)
}
/** `s.turn` has just left the game: hand the turn on. */
function leave(s: State, reason: OutReason) {
  const me = s.turn
  eliminate(s, me, reason)
  if (s.active.length > 1) advance(s)
}

function notation(s: State, a: Play, n: State, guarded: boolean, captured: Piece[], captureForNotation?: Piece) {
  const p = moverAt(s, a.from)!
  if (isStoneWall(a)) return `${a.to === castleSides(p.color)[0].to ? 'O-O' : 'O-O-O'} (Stone Wall)`
  if (a.picks) return `${PIECES[p.special!].ability}: ${a.picks.join('-')}`
  if (p.type === 'k' && castleSides(p.color).some((c) => c.to === a.to) && a.from === homeSquare(p.color, KING_FILE, 0))
    return a.to === castleSides(p.color)[0].to ? 'O-O' : 'O-O-O'
  const takes = captured.length > 0 || guarded || Boolean(captureForNotation)
  const letter = p.type === 'p' ? '' : p.type.toUpperCase()
  const gives = n.active.some((c) => c !== s.turn && inCheck(n, c))
  return `${letter}${a.from}${takes ? 'x' : '-'}${a.to}${a.promotion && !guarded ? '=' + a.promotion.toUpperCase() : ''}${guarded ? ' (guarded)' : ''}${gives ? '+' : ''}`
}

interface Run { s: State; history: HistoryItem[]; captured: Snapshot['captured']; lastMove: Snapshot['lastMove']; affected: Square[] }
const replays = new WeakMap<Action[], { n: number; setup?: Setup; out: Run }>()
// Last result per setup object, so several games (rooms) can each continue from where they were.
const NO_SETUP: Setup = {}
const recent = new WeakMap<Setup, { actions: Action[]; out: Run }>()
/** The game is the action list replayed from the start. A list that only grew by a few actions continues from the last result. */
function replay(actions: Action[], setup?: Setup): Run {
  const key = setup ?? NO_SETUP
  const hit = replays.get(actions)
  if (hit && hit.setup === setup && hit.n === actions.length) return hit.out
  const latest = recent.get(key)
  const resume = latest && latest.actions.length <= actions.length
    && latest.actions.every((a, i) => a === actions[i]) ? latest : undefined
  const out = replayFrom(actions.slice(resume ? resume.actions.length : 0), setup, resume?.out)
  replays.set(actions, { n: actions.length, setup, out })
  recent.set(key, { actions: actions.slice(), out })
  return out
}

function replayFrom(actions: Action[], setup?: Setup, from?: Run): Run {
  let s = from?.s ?? create(setup)
  const history: HistoryItem[] = [...(from?.history ?? [])]
  const captured: Snapshot['captured'] = from
    ? { r: [...from.captured.r], b: [...from.captured.b], y: [...from.captured.y], g: [...from.captured.g] }
    : { r: [], b: [], y: [], g: [] }
  let lastMove = from?.lastMove, affected = from?.affected ?? []
  for (const a of actions) {
    if (s.active.length <= 1) throw new Error('The game is over')
    const mover = s.turn
    if (isResign(a)) {
      const who = a.player ?? mover
      if (!s.active.includes(who)) throw new Error('That player is not in the game')
      const next = clone(s)
      if (who === mover) leave(next, 'resignation')
      else eliminate(next, who, 'resignation')
      history.push({ color: who, text: 'resigns' })
      s = next
      affected = []; lastMove = undefined
      continue
    }
    const legal = isStoneWall(a)
      ? validStoneWallCastle(s, a) && safe(s, a)
      : a.picks
        ? abilitiesFrom(s, a.from).some((o) => o.picks.join() === a.picks!.join())
        : movesFrom(s, a.from).some((m) => m.to === a.to && m.promotion === a.promotion)
    if (!legal) throw new Error('Illegal action')
    const done = execute(s, a)
    const text = notation(s, a, done.n, done.guarded, done.captured, done.captureForNotation)
    endTurn(done.n)
    history.push({ color: mover, text })
    for (const piece of done.captured) captured[piece.color].push(piece.type)
    affected = isStoneWall(a) ? wallSquares(a.to) : a.picks ? [a.from, ...a.picks] : []
    lastMove = a.picks ? undefined : { from: a.from, to: a.to, captured: done.captureForNotation?.type ?? done.captured[0]?.type }
    s = done.n
  }
  return { s, history, captured, lastMove, affected }
}

export function snapshot(actions: Action[], setup?: Setup): Snapshot {
  const { s, ...rest } = replay(actions, setup)
  const kings = s.pieces.filter((p) => p.type === 'k')
  const material = s.pieces.some((p) => p.type !== 'k')
  const result: Result | undefined = s.active.length === 1 ? { winner: s.active[0], reason: 'last player standing' }
    : !material ? { winner: null, reason: 'insufficient material' }
      : s.half >= 50 * s.active.length ? { winner: null, reason: 'no progress' } : undefined
  const checked = kings.filter((k) => inCheck(s, k.color)).map((k) => k.color)
  return {
    ...rest, seats: PLAYERS.filter((c) => s.active.includes(c) || s.out.some((o) => o.color === c)),
    pieces: s.pieces, turn: s.turn, effects: s.effects, events: s.events, active: s.active, out: s.out, justOut: s.justOut,
    inCheck: checked.includes(s.turn), checked, result,
  }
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
  if (!king || king.type !== 'k' || king.color !== s.turn || king.square !== homeSquare(king.color, KING_FILE, 0)) return false
  const side = castleSides(king.color).find((c) => c.to === a.to)
  if (!side || a.rook !== side.rook) return false
  const rook = pieceAt(s, side.rook)
  if (rook?.color !== king.color || rook.special !== 'sacreficer') return false
  if (!movesFrom(s, king.square).some((move) => move.to === a.to)) return false
  const sanctuary = wallSquares(a.to)
  return !s.pieces.some((piece) => !piece.hidden && piece.color !== king.color && sanctuary.includes(piece.square))
}

export function legalStoneWallCastle(actions: Action[], rookFrom: Square, setup?: Setup): StoneWallAction | undefined {
  if (snapshot(actions, setup).result) return
  const s = replay(actions, setup).s
  const rook = pieceAt(s, rookFrom)
  if (!rook || rook.special !== 'sacreficer' || rook.color !== s.turn || has(s, rook, 'frozen')) return
  const side = castleSides(rook.color).find((c) => c.rook === rook.square)
  if (!side) return
  const action: StoneWallAction = { from: homeSquare(rook.color, KING_FILE, 0), to: side.to, rook: rook.square, stoneWall: true }
  return validStoneWallCastle(s, action) && safe(s, action) ? action : undefined
}
