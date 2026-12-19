// Piece definitions. A new piece is a new entry, using these traits or adding one.
import type { Kind, PieceType } from './types'

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythical'] as const
export type Rarity = (typeof RARITIES)[number]

export interface Definition {
  name: string; description: string; rarity: Rarity
  class: PieceType; movement: string; abilityType: 'passive' | 'triggered' | 'active'
  ability: string; abilityText: string; cooldown?: number; maxUses?: number; art: string; species?: string
  knightMoves?: boolean; intercepts?: boolean; reviveAfter?: number
  /** How many of the target's turns an effect lasts (default 1). Used by Freeze. */
  duration?: number
  active?: 'kingExchange' | 'telekinesis' | 'freeze' | 'stoneWall'
}
const art = (n: string) => `/assets/pieces/special/mvp/${n}.png`

export const PIECES: Record<Kind, Definition> = {
  teleporter: { name: 'Teleporter', description: 'A pawn that can rescue its King.', rarity: 'Rare', class: 'p', movement: 'Pawn', abilityType: 'active', ability: 'King Exchange', abilityText: 'While your King is in check, swap places with it if that escapes the check.', cooldown: 6, art: art('teleporter'), active: 'kingExchange' },
  guardian: { name: 'Guardian', description: 'A loyal pawn that shields its neighbours.', rarity: 'Rare', class: 'p', movement: 'Pawn', abilityType: 'triggered', ability: 'Sacrifice Protection', abilityText: 'Dies in place of an adjacent friendly piece (not the King).', maxUses: 1, art: art('guardian'), intercepts: true },
  bomber: { name: 'The Bomber', description: 'A pawn that takes its captor with it.', rarity: 'Epic', class: 'p', movement: 'Pawn', abilityType: 'triggered', ability: 'Deadly Payload', abilityText: 'When an enemy captures it, both pieces disappear. A King survives and is never captured.', art: art('The Bomber') },
  shadowHorse: { name: 'Shadow Horse', description: 'An umbral knight that slips into the shadows when captured.', rarity: 'Legendary', class: 'n', movement: 'Knight', abilityType: 'triggered', ability: 'Shadow Escape', abilityText: 'When captured by a non-King, hide beneath the attacker. Move on your next turn or be eliminated. Cooldown 3: it cannot escape again until 3 of your turns have passed.', cooldown: 3, species: 'Umbral', art: art('Shadow Horse') },
  iceHorse: { name: 'Ice Horse', description: 'A frostborn knight that freezes the path it leaps across.', rarity: 'Legendary', class: 'n', movement: 'Knight', abilityType: 'triggered', ability: 'Frozen Trail', abilityText: 'Knight moves freeze the two crossed squares and immobilize enemy pieces caught in the trail for one turn.', species: 'Frostborn', art: art('Ice Horse') },
  dragon: { name: 'Dragon', description: 'Rules lines and leaps alike.', rarity: 'Legendary', class: 'q', movement: 'Queen + Knight', abilityType: 'passive', ability: 'Draconic Flight', abilityText: 'Moves as a Queen or a Knight.', art: art('dragon'), knightMoves: true },
  phoenix: { name: 'Phoenix', description: 'Rises once from its ashes.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'triggered', ability: 'Resurrection', abilityText: 'Returns to its starting square two of your turns after capture, if the square is free.', maxUses: 1, art: art('phoenix'), reviveAfter: 2 },
  wizard: { name: 'Wizard', description: 'Moves allies with its mind.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'active', ability: 'Telekinesis', abilityText: 'Move a friendly piece (not the King) one square to an empty square.', cooldown: 4, art: art('wizard'), active: 'telekinesis' },
  iceMage: { name: 'Ice Mage', description: 'Stops enemies cold.', rarity: 'Epic', class: 'b', movement: 'Bishop', abilityType: 'active', ability: 'Freeze', abilityText: 'Freeze an enemy (not the King) up to 3 clear diagonal squares away for its next 2 turns.', cooldown: 5, duration: 2, art: art('ice_mage'), active: 'freeze' },
  sacreficer: { name: 'Dark Rook', description: 'A dark rook that raises a protective stone wall when the King castles with it.', rarity: 'Epic', class: 'r', movement: 'Rook', abilityType: 'active', ability: 'Stone Wall', abilityText: 'Once per game, when the King can legally castle with this rook, activate to castle and protect the King and nearby allies inside a 3×3 sanctuary for 3 full rounds. Enemies cannot enter or attack through it; allies may leave.', maxUses: 1, art: art('Sacrificateur'), active: 'stoneWall' },
}
