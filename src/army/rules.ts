// Client-side mirror of the database rules, for instant feedback only. The database decides.
import { CATALOG } from '../data/catalog'
import { PIECES } from '../engine/pieces'
import type { Color, Kind, PieceType, Setup, Square } from '../engine/types'

export const SLOT_CLASSES: PieceType[] = [...'rnbqkbnr', ...'pppppppp'] as PieceType[]
export const MAX_SPECIALS = 4
const classic = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook', ...Array<string>(8).fill('pawn')]
export const classicArmy = () => [...classic]

export function validateArmy(slots: (string | undefined)[], owned: ReadonlySet<string>): string[] {
  const errors: string[] = []
  if (slots.length !== 16 || slots.some((s) => !s)) return ['An army needs exactly 16 pieces']
  const found = slots.map((id) => CATALOG.find((p) => p.id === id))
  found.forEach((p, i) => { if (!p || p.class !== SLOT_CLASSES[i]) errors.push(`${p?.name ?? 'Unknown piece'} does not fit slot ${i + 1}`) })
  const specials = found.filter((p) => p?.isSpecial)
  if (found.filter((p) => p?.class === 'k').length !== 1) errors.push('An army needs exactly one King')
  if (specials.length > MAX_SPECIALS) errors.push('An army may hold at most four special pieces')
  for (const p of new Set(specials)) {
    if (specials.filter((q) => q === p).length > 1) errors.push(`Only one ${p!.name} is allowed`)
    if (!owned.has(p!.id)) errors.push(`You do not own ${p!.name}`)
  }
  return errors
}

export function slotSquare(color: Color, pos: number): Square {
  const rank = pos < 8 ? (color === 'w' ? 1 : 8) : color === 'w' ? 2 : 7
  return 'abcdefgh'[pos % 8] + rank
}

/** Engine setup for a game between two armies. */
export function armiesToSetup(white: string[], black: string[]): Setup {
  const specials: Record<Square, Kind> = {}
  for (const [color, army] of [['w', white], ['b', black]] as const)
    army.forEach((id, pos) => { if (id in PIECES) specials[slotSquare(color, pos)] = id as Kind })
  return { specials }
}
