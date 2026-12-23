// Four-player free-for-all on a 14x14 cross board, with the NotChess special pieces.
import { PIECES } from '../engine/pieces'
import type { Kind, PieceType } from '../engine/types'
import { classicArmy } from '../army/rules'

export type Piece = { id: number; c: number; t: PieceType; s?: Kind; home: number; moved?: boolean; frozen?: number; cd?: number; reborn?: boolean }
type Held = { p: Piece; at: number }
export type State = {
  b: (Piece | null)[]; turn: number; alive: boolean[]; quiet: number; winner?: number
  shadows: Held[]; ashes: (Held & { turns: number })[]
  walls: { c: number; sq: number[]; turns: number }[]; trails: { c: number; id: number; sq: number[] }[]
}
export type Move = { from: number; to: number; kind?: 'shadow' | 'swap' | 'tele' | 'freeze' | 'wall' | 'castle'; drop?: number }

export const N = 14
export const onBoard = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && !((x < 3 || x > 10) && (y < 3 || y > 10))
const VALUE = { p: 1, n: 3, b: 3.5, r: 5, q: 9, k: 100 }
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const AROUND = [...ORTHO, ...DIAG]
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const FORWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]] // seats: bottom, left, top, right
const step = (i: number, dx: number, dy: number) => {
  const x = (i % N) + dx, y = Math.floor(i / N) + dy
  return onBoard(x, y) ? y * N + x : -1
}

export function start(army: string[] = classicArmy()): State {
  const b: (Piece | null)[] = Array(N * N).fill(null)
  const types: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
  for (let c = 0; c < 4; c++) for (let slot = 0; slot < 16; slot++) {
    const a = (slot % 8) + 3, d = slot < 8 ? 0 : 1
    const [x, y] = [[a, 13 - d], [d, a], [a, d], [13 - d, a]][c]
    const home = y * N + x, kind = army[slot] in PIECES ? (army[slot] as Kind) : undefined
    b[home] = { id: c * 16 + slot, c, t: d ? 'p' : types[slot], s: kind, home }
  }
  return { b, turn: 0, alive: [true, true, true, true], quiet: 0, shadows: [], ashes: [], walls: [], trails: [] }
}

const walled = (s: State, i: number, c: number) => s.walls.some((w) => w.c !== c && w.sq.includes(i))
const iced = (s: State, i: number, p: Piece) => p.t !== 'k' && s.trails.some((t) => t.id !== p.id && t.sq.includes(i))

/** Squares a piece reaches. `attacks` selects controlled squares instead of moves. */
function reach(s: State, p: Piece, from: number, attacks = false): number[] {
  const out: number[] = []
  const open = (i: number) => i >= 0 && !walled(s, i, p.c) && (attacks || !iced(s, i, p))
  if (p.t === 'p') {
    const [dx, dy] = FORWARD[p.c]
    for (const side of [-1, 1]) {
      const i = step(from, dx || side, dy || side)
      if (open(i) && (attacks || (s.b[i] && s.b[i]!.c !== p.c))) out.push(i)
    }
    const one = step(from, dx, dy)
    if (!attacks && open(one) && !s.b[one]) {
      out.push(one)
      const two = step(one, dx, dy)
      if (from === p.home && open(two) && !s.b[two]) out.push(two)
    }
    return out
  }
  const dirs = p.t === 'n' ? KNIGHT : p.t === 'b' ? DIAG : p.t === 'r' ? ORTHO : AROUND
  const run = (list: number[][], slide: boolean) => {
    for (const [dx, dy] of list) {
      for (let i = step(from, dx, dy); open(i); i = step(i, dx, dy)) {
        if (s.b[i]?.c !== p.c) out.push(i)
        if (s.b[i] || !slide) break
      }
    }
  }
  run(dirs, p.t !== 'n' && p.t !== 'k')
  if (p.s && PIECES[p.s].knightMoves) run(KNIGHT, false)
  return out
}

const attacked = (s: State, square: number, by: number) => s.b.some((p, i) => p && p.c !== by && !p.frozen && reach(s, p, i, true).includes(square))
const kingAt = (s: State, c: number) => s.b.findIndex((p) => p?.c === c && p.t === 'k')
export const inCheck = (s: State, c: number) => kingAt(s, c) >= 0 && attacked(s, kingAt(s, c), c)

/** Board change only: no turn hand-over. */
function execute(state: State, m: Move): State {
  const s: State = { ...state, b: state.b.map((p) => p && { ...p }), shadows: state.shadows.slice(), ashes: state.ashes.slice(), walls: state.walls.slice(), trails: state.trails.slice(), alive: state.alive.slice() }
  const mine = s.shadows.find((h) => h.p.c === s.turn)
  s.shadows = s.shadows.filter((h) => h !== mine) // a shadow that does not move this turn is lost
  s.quiet++
  if (m.kind === 'swap' || m.kind === 'tele' || m.kind === 'freeze') {
    const user = m.kind === 'tele' ? s.b.find((p) => p?.c === s.turn && p.s === 'wizard' && !p.cd && !p.frozen)! : s.b[m.from]!
    if (m.kind === 'swap') [s.b[m.from], s.b[m.to]] = [s.b[m.to], s.b[m.from]]
    if (m.kind === 'tele') { s.b[m.to] = s.b[m.from]; s.b[m.from] = null }
    if (m.kind === 'freeze') s.b[m.to]!.frozen = PIECES.iceMage.duration
    user.cd = PIECES[user.s!].cooldown
    return s
  }
  const p = m.kind === 'shadow' ? mine!.p : s.b[m.from]!
  const victim = s.b[m.to]
  if (p.t === 'p' || victim) s.quiet = 0
  if (victim && victim.t !== 'k') {
    const guard = s.b.findIndex((g, i) => g?.s === 'guardian' && g !== victim && g.c === victim.c && !g.frozen
      && AROUND.some(([x, y]) => step(i, x, y) === m.to) && !inCheck({ ...s, b: s.b.map((q) => (q === g ? null : q)) }, g.c))
    if (guard >= 0) { s.b[guard] = null; return s }
  }
  if (m.kind !== 'shadow') s.b[m.from] = null
  if (victim?.s === 'bomber' && p.t !== 'k') { s.b[m.to] = null; return s }
  if (victim?.s === 'shadowHorse' && !victim.cd && p.t !== 'k') s.shadows.push({ p: { ...victim, cd: PIECES.shadowHorse.cooldown }, at: m.to })
  else if (victim?.s === 'phoenix' && !victim.reborn) s.ashes.push({ p: victim, at: victim.home, turns: PIECES.phoenix.reviveAfter! })
  s.b[m.to] = p
  p.moved = true
  const [x, y] = [m.to % N, Math.floor(m.to / N)]
  if (p.t === 'p' && [y <= 6, x >= 7, y >= 7, x <= 6][p.c]) { p.t = 'q'; p.s = undefined }
  if (m.drop !== undefined) { // castling: the rook lands on the square the king crossed
    const rook = s.b[m.drop]!
    s.b[(m.from + m.to) / 2] = { ...rook, moved: true }
    s.b[m.drop] = null
    if (m.kind === 'wall') s.walls.push({ c: p.c, turns: 3, sq: [m.to, ...AROUND.map(([dx, dy]) => step(m.to, dx, dy)).filter((i) => i >= 0)] })
  }
  if (p.s === 'iceHorse' && victim?.s !== 'shadowHorse') {
    const dx = x - (m.from % N), dy = y - Math.floor(m.from / N), long = Math.abs(dx) === 2 ? [Math.sign(dx), 0] : [0, Math.sign(dy)]
    const sq = [step(m.from, long[0], long[1]), step(m.from, 2 * long[0], 2 * long[1])].filter((i) => i >= 0)
    s.trails.push({ c: p.c, id: p.id, sq })
    for (const i of sq) { const q = s.b[i]; if (q && q.c !== p.c && q.t !== 'k') q.frozen ||= 1 }
  }
  return s
}

export function legalMoves(s: State): Move[] {
  const out: Move[] = [], me = s.turn, check = inCheck(s, me), king = kingAt(s, me)
  const wizard = s.b.some((p) => p?.c === me && p.s === 'wizard' && !p.cd && !p.frozen)
  for (const h of s.shadows) if (h.p.c === me) for (const to of reach(s, h.p, h.at)) if (s.b[to]?.t !== 'k') out.push({ from: h.at, to, kind: 'shadow' })
  s.b.forEach((p, from) => {
    if (p?.c !== me) return
    if (wizard && p.t !== 'k' && !p.frozen) for (const [dx, dy] of AROUND) {
      const to = step(from, dx, dy)
      if (to >= 0 && !s.b[to] && !walled(s, to, me) && !iced(s, to, p)) out.push({ from, to, kind: 'tele' })
    }
    if (p.frozen) return
    for (const to of reach(s, p, from)) out.push({ from, to })
    if (p.s === 'teleporter' && !p.cd && check && !walled(s, king, me)) out.push({ from, to: king, kind: 'swap' })
    if (p.s === 'iceMage' && !p.cd) for (const [dx, dy] of DIAG) {
      let i = step(from, dx, dy)
      for (let n = 1; n <= 3 && i >= 0 && !walled(s, i, me); n++, i = step(i, dx, dy)) {
        const q = s.b[i]
        if (q) { if (q.c !== me && q.t !== 'k') out.push({ from, to: i, kind: 'freeze' }); break }
      }
    }
    if (p.t === 'k' && !p.moved && !check) for (const [dx, dy] of me % 2 ? [[0, 1], [0, -1]] : ORTHO.slice(0, 2)) {
      let i = step(from, dx, dy)
      while (i >= 0 && !s.b[i]) i = step(i, dx, dy)
      const rook = s.b[i], mid = step(from, dx, dy), to = step(from, 2 * dx, 2 * dy)
      if (!rook || rook.c !== me || rook.t !== 'r' || rook.moved || rook.frozen || to < 0 || s.b[mid] || s.b[to] || attacked(s, mid, me)) continue
      out.push({ from, to, drop: i, kind: 'castle' })
      if (rook.s === 'sacreficer') out.push({ from, to, drop: i, kind: 'wall' })
    }
  })
  return out.filter((m) => !inCheck(execute(s, m), me))
}

/** Plays a legal move, hands over the turn and removes anyone who cannot play. */
export function apply(state: State, m: Move): State {
  const s = execute(state, m)
  for (const p of s.b) if (p?.c === s.turn && p.frozen) p.frozen--
  const eliminate = (c: number) => {
    s.alive[c] = false
    s.b = s.b.map((p) => (p?.c === c ? null : p))
    s.shadows = s.shadows.filter((h) => h.p.c !== c)
    s.ashes = s.ashes.filter((h) => h.p.c !== c)
    s.walls = s.walls.filter((w) => w.c !== c)
  }
  for (let c = 0; c < 4; c++) if (s.alive[c] && kingAt(s, c) < 0) eliminate(c)
  for (;;) {
    const left = [0, 1, 2, 3].filter((c) => s.alive[c])
    if (left.length === 1) return { ...s, winner: left[0] }
    do s.turn = (s.turn + 1) % 4; while (!s.alive[s.turn])
    const c = s.turn
    for (const p of s.b) if (p?.c === c && p.cd) p.cd--
    s.trails = s.trails.filter((t) => t.c !== c)
    s.walls = s.walls.map((w) => (w.c === c ? { ...w, turns: w.turns - 1 } : w)).filter((w) => w.turns > 0)
    s.ashes = s.ashes.map((h) => (h.p.c === c ? { ...h, turns: h.turns - 1 } : h)).filter((h) => {
      if (h.turns > 0) return true
      if (!s.b[h.at]) s.b[h.at] = { ...h.p, reborn: true, frozen: 0 }
      return false
    })
    if (legalMoves(s).length) break
    eliminate(c)
  }
  if (s.quiet >= 200) {
    const score = (c: number) => s.b.reduce((v, p) => v + (p?.c === c ? VALUE[p.t] : 0), 0)
    s.winner = [0, 1, 2, 3].filter((c) => s.alive[c]).sort((a, z) => score(z) - score(a))[0]
  }
  return s
}

/** One move deep: grab material, keep pieces safe, give check. */
export function botMove(s: State, random = Math.random): Move {
  const me = s.turn, centre = (i: number) => -Math.abs((i % N) - 6.5) - Math.abs(Math.floor(i / N) - 6.5)
  let best!: Move, top = -Infinity
  for (const m of legalMoves(s)) {
    const n = execute(s, m), piece = s.b[m.from], victim = s.b[m.to]
    let score = random()
    const material = (st: State, mine: boolean) => st.b.reduce((v, p) => v + (p && (p.c === me) === mine && p.t !== 'k' ? VALUE[p.t] : 0), 0)
    score += (material(s, false) - material(n, false)) * 10 - (material(s, true) - material(n, true)) * 8
    if (m.kind === 'freeze') score += VALUE[victim!.t] * (victim!.frozen ? 0 : 2)
    else if (m.kind === 'wall') score += 6
    else if (m.kind === 'castle') score += 3
    else if (piece && n.b[m.to]?.id === piece.id) {
      if (piece.t !== 'k') score += (centre(m.to) - centre(m.from)) * (m.kind === 'tele' ? 0.1 : 0.3)
      if (attacked(n, m.to, me)) score -= VALUE[piece.t] * 8
      if (attacked(s, m.from, me)) score += VALUE[piece.t] * 4
    }
    if ([0, 1, 2, 3].some((c) => c !== me && s.alive[c] && inCheck(n, c))) score += 4
    if (score > top) { top = score; best = m }
  }
  return best
}
