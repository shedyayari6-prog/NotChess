// Four-player free-for-all on a 14x14 cross board. Separate rules: classic pieces only.
export type Piece = { c: number; t: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }
export type State = { b: (Piece | null)[]; turn: number; alive: boolean[]; quiet: number; winner?: number }
export type Move = [from: number, to: number]

export const N = 14
export const onBoard = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && !((x < 3 || x > 10) && (y < 3 || y > 10))
const VALUE = { p: 1, n: 3, b: 3.5, r: 5, q: 9, k: 100 }
// Seats in clockwise turn order: bottom, left, top, right. y = 0 is the top row.
const FORWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]

export function start(): State {
  const b: (Piece | null)[] = Array(N * N).fill(null)
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'] as const
  back.forEach((t, i) => {
    const a = i + 3
    const spots = [[a, 13, a, 12], [0, a, 1, a], [a, 0, a, 1], [13, a, 12, a]]
    spots.forEach(([x, y, px, py], c) => { b[y * N + x] = { c, t }; b[py * N + px] = { c, t: 'p' } })
  })
  return { b, turn: 0, alive: [true, true, true, true], quiet: 0 }
}

function targets(b: State['b'], from: number): number[] {
  const { c, t } = b[from]!
  const x = from % N, y = Math.floor(from / N), out: number[] = []
  const free = (i: number, j: number) => onBoard(i, j) && !b[j * N + i]
  const foe = (i: number, j: number) => onBoard(i, j) && b[j * N + i] && b[j * N + i]!.c !== c
  if (t === 'p') {
    const [dx, dy] = FORWARD[c]
    if (free(x + dx, y + dy)) {
      out.push(from + dy * N + dx)
      const home = [y === 12, x === 1, y === 1, x === 12][c]
      if (home && free(x + 2 * dx, y + 2 * dy)) out.push(from + 2 * (dy * N + dx))
    }
    for (const s of [-1, 1]) {
      const i = x + dx + (dy ? s : 0), j = y + dy + (dx ? s : 0)
      if (foe(i, j)) out.push(j * N + i)
    }
    return out
  }
  const dirs = t === 'n' ? KNIGHT : t === 'b' ? DIAG : t === 'r' ? ORTHO : [...DIAG, ...ORTHO]
  for (const [dx, dy] of dirs) {
    for (let i = x + dx, j = y + dy; onBoard(i, j); i += dx, j += dy) {
      if (!free(i, j)) { if (foe(i, j)) out.push(j * N + i); break }
      out.push(j * N + i)
      if (t === 'n' || t === 'k') break
    }
  }
  return out
}

const attacked = (b: State['b'], square: number, by: number) => b.some((p, i) => p && p.c !== by && targets(b, i).includes(square))
export const inCheck = (b: State['b'], c: number) => {
  const king = b.findIndex((p) => p?.c === c && p.t === 'k')
  return king >= 0 && attacked(b, king, c)
}

function moved(b: State['b'], [from, to]: Move) {
  const next = b.slice(), p = next[from]!
  const x = to % N, y = Math.floor(to / N)
  const promote = p.t === 'p' && [y <= 6, x >= 7, y >= 7, x <= 6][p.c]
  next[to] = promote ? { c: p.c, t: 'q' } : p
  next[from] = null
  return next
}

export const legalMoves = (s: State): Move[] =>
  s.b.flatMap((p, from) => (p?.c === s.turn ? targets(s.b, from).map((to): Move => [from, to]) : []))
    .filter((m) => !inCheck(moved(s.b, m), s.turn))

/** Plays a legal move, then removes anyone who lost their king or cannot move on their turn. */
export function apply(s: State, m: Move): State {
  const victim = s.b[m[1]]
  const n: State = { b: moved(s.b, m), turn: s.turn, alive: s.alive.slice(), quiet: victim || s.b[m[0]]!.t === 'p' ? 0 : s.quiet + 1 }
  const eliminate = (c: number) => { n.alive[c] = false; n.b = n.b.map((p) => (p?.c === c ? null : p)) }
  if (victim?.t === 'k') eliminate(victim.c)
  for (;;) {
    const left = [0, 1, 2, 3].filter((c) => n.alive[c])
    if (left.length === 1) return { ...n, winner: left[0] }
    do n.turn = (n.turn + 1) % 4; while (!n.alive[n.turn])
    if (legalMoves(n).length) break
    eliminate(n.turn)
  }
  // Endless shuffling: after 200 moves without a capture or pawn move, most material wins.
  if (n.quiet >= 200) {
    const score = (c: number) => n.b.reduce((v, p) => v + (p?.c === c ? VALUE[p.t] : 0), 0)
    n.winner = [0, 1, 2, 3].filter((c) => n.alive[c]).sort((a, z) => score(z) - score(a))[0]
  }
  return n
}

/** One move deep: grab material, avoid leaving the piece where it can be taken, press forward. */
export function botMove(s: State, random = Math.random): Move {
  const centre = (i: number) => -Math.abs((i % N) - 6.5) - Math.abs(Math.floor(i / N) - 6.5)
  let best!: Move, top = -Infinity
  for (const m of legalMoves(s)) {
    const [from, to] = m, piece = s.b[from]!, b = moved(s.b, m)
    let score = random() + (s.b[to] ? VALUE[s.b[to]!.t] * 10 : 0)
    if (piece.t !== 'k') score += (centre(to) - centre(from)) * 0.3
    if (attacked(b, to, s.turn)) score -= VALUE[b[to]!.t] * 8
    if (attacked(s.b, from, s.turn)) score += VALUE[piece.t] * 4
    if ([0, 1, 2, 3].some((c) => c !== s.turn && s.alive[c] && inCheck(b, c))) score += 4
    if (score > top) { top = score; best = m }
  }
  return best
}
