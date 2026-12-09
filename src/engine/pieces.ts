// Piece definitions. A new piece is a new entry, using these traits or adding one.
import type { Kind, PieceType } from './types'

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythical'] as const
export type Rarity = (typeof RARITIES)[number]

export interface Definition {
  name: string; description: string; rarity: Rarity
  class: PieceType; movement: string; abilityType: 'passive' | 'triggered' | 'active'
  ability: string; abilityText: string; cooldown?: number; maxUses?: number; art: string
  knightMoves?: boolean; intercepts?: boolean; reviveAfter?: number
  active?: 'kingExchange' | 'telekinesis' | 'freeze'
}
const art = (n: string) => `/assets/pieces/special/mvp/${n}.png`

export const PIECES: Record<Kind, Definition> = {
  teleporter: { name: 'Teleporter', description: 'A pawn that can rescue its King.', rarity: 'Rare', class: 'p', movement: 'Pawn', abilityType: 'active', ability: 'King Exchange', abilityText: 'While your King is in check, swap places with it if that escapes the check.', cooldown: 6, art: art('teleporter'), active: 'kingExchange' },
  guardian: { name: 'Guardian', description: 'A loyal pawn that shields its neighbours.', rarity: 'Rare', class: 'p', movement: 'Pawn', abilityType: 'triggered', ability: 'Sacrifice Protection', abilityText: 'Dies in place of an adjacent friendly piece (not the King).', maxUses: 1, art: art('guardian'), intercepts: true },
  dragon: { name: 'Dragon', description: 'Rules lines and leaps alike.', rarity: 'Legendary', class: 'q', movement: 'Queen + Knight', abilityType: 'passive', ability: 'Draconic Flight', abilityText: 'Moves as a Queen or a Knight.', art: art('dragon'), knightMoves: true },
  phoenix: { name: 'Phoenix', description: 'Rises once from its ashes.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'triggered', ability: 'Resurrection', abilityText: 'Returns to its starting square two of your turns after capture, if the square is free.', maxUses: 1, art: art('phoenix'), reviveAfter: 2 },
  wizard: { name: 'Wizard', description: 'Moves allies with its mind.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'active', ability: 'Telekinesis', abilityText: 'Move a friendly piece (not the King) one square to an empty square.', cooldown: 4, art: art('wizard'), active: 'telekinesis' },
  iceMage: { name: 'Ice Mage', description: 'Stops enemies cold.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'active', ability: 'Freeze', abilityText: 'Freeze an enemy (not the King) up to 3 clear diagonal squares away for its next turn.', cooldown: 5, art: art('ice_mage'), active: 'freeze' },
}
