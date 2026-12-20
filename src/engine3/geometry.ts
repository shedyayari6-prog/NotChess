// The board: a 14×14 cross (the four 3×3 corners are cut off). Files a–n, ranks 1–14.
// Each army is the standard army rotated about the centre: red at the bottom, blue on the left, yellow at the top,
// green on the right (only in four-player games).
import type { Player, Square } from './types'

export const SIZE = 14
export const FILES = 'abcdefghijklmn'
export const PLAYERS: readonly Player[] = ['r', 'b', 'y', 'g']
export const THREE_PLAYERS: readonly Player[] = ['r', 'b', 'y']
/** A pawn promotes on its 11th rank (counted from its own back rank). */
export const PROMOTION_RANK = 10

export const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
export const AROUND = [...LINE, ...DIAG]
export const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]

export const onBoard = (x: number, y: number) =>
  x >= 0 && x < SIZE && y >= 0 && y < SIZE && !((x < 3 || x > 10) && (y < 3 || y > 10))
export const toSq = (x: number, y: number): Square => FILES[x] + (y + 1)
export const fromSq = (s: Square): [number, number] => [FILES.indexOf(s[0]), Number(s.slice(1)) - 1]

export function offset(s: Square, dx: number, dy: number): Square | undefined {
  const [x, y] = fromSq(s)
  return onBoard(x + dx, y + dy) ? toSq(x + dx, y + dy) : undefined
}

export const ALL_SQUARES: Square[] = Array.from({ length: SIZE * SIZE }, (_, i) => [i % SIZE, Math.floor(i / SIZE)] as const)
  .filter(([x, y]) => onBoard(x, y)).map(([x, y]) => toSq(x, y))

// o: where the player's a-file/back rank starts, f: towards its right (the "h-file"), d: forward.
const FRAME: Record<Player, { o: number[]; f: number[]; d: number[] }> = {
  r: { o: [3, 0], f: [1, 0], d: [0, 1] },
  b: { o: [0, 10], f: [0, -1], d: [1, 0] },
  y: { o: [10, 13], f: [-1, 0], d: [0, -1] },
  g: { o: [13, 3], f: [0, 1], d: [-1, 0] },
}
export const forwardOf = (c: Player) => FRAME[c].d
export const rightOf = (c: Player) => FRAME[c].f
/** The square at file i (0–7, rook to rook) and rank j (0 = back rank, 1 = pawns) of a player's own side. */
export const homeSquare = (c: Player, i: number, j: number): Square => {
  const { o, f, d } = FRAME[c]
  return toSq(o[0] + i * f[0] + j * d[0], o[1] + i * f[1] + j * d[1])
}
/** How far a square is from a player's back rank, counted in that player's own forward direction (0 = back rank). */
export const rankOf = (c: Player, s: Square) => {
  const { o, d } = FRAME[c], [x, y] = fromSq(s)
  return (x - o[0]) * d[0] + (y - o[1]) * d[1] + 0 // + 0 turns -0 into 0
}
export const nextPlayer = (c: Player): Player => PLAYERS[(PLAYERS.indexOf(c) + 1) % PLAYERS.length]
