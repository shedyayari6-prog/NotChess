// One catalog for UI and database seed. Special entries come from the engine definitions.
import { PIECES, type Definition, type Rarity } from '../engine/pieces.ts'

export const CLASS_NAMES = { k: 'King', q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' }
export interface CatalogPiece extends Omit<Definition, 'rarity' | 'abilityType' | 'art'> {
  id: string; rarity: Rarity; abilityType?: Definition['abilityType']; art: string; isSpecial: boolean; starter: number
}
const standard = ([
  ['king', 'k', 1, 'One square any way; may castle.', 'Keep it safe: checkmate loses.'],
  ['queen', 'q', 1, 'Any distance in straight lines or diagonals.', 'The most mobile standard piece.'],
  ['rook', 'r', 2, 'Any distance in straight lines.', 'Strong on open files.'],
  ['bishop', 'b', 2, 'Any distance diagonally.', 'Stays on one square colour.'],
  ['knight', 'n', 2, 'An L-shaped jump.', 'Leaps over other pieces.'],
  ['pawn', 'p', 8, 'Forward one (two from the start); captures diagonally.', 'Can promote on the last rank.'],
] as const).map(([id, cls, starter, movement, description]): CatalogPiece => ({
  id, class: cls, starter, movement, description, name: CLASS_NAMES[cls], rarity: 'Common',
  ability: '', abilityText: '', art: `/assets/pieces/standard/ivory/${id}.png`, isSpecial: false,
}))
export const CATALOG: CatalogPiece[] = [
  ...standard,
  ...Object.entries(PIECES).map(([id, d]) => ({ ...d, id, isSpecial: true, starter: 0 })),
]
