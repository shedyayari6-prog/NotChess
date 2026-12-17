import { PIECES } from '../../engine/pieces'
import type { Ability, Snapshot, Square } from '../../engine/types'
import { Button } from '../Button'
import { colorNames, pieceNames } from './PieceIcon'

interface Props {
  game: Snapshot & {
    inspected?: Square; selected?: Square; picks?: Square[]; abilities: Ability[]; activate: () => void
    stoneWallAvailable?: boolean
  }
}

export function AbilityPanel({ game }: Props) {
  const piece = game.pieces.find((p) => p.square === game.inspected)
  if (!piece?.special) return null
  const def = PIECES[piece.special]
  const effect = (type: string) => game.effects.find((e) => e.pieceId === piece.id && e.type === type)
  const wait = effect('cooldown')?.turns
  const isSacreficer = piece.special === 'sacreficer'
  const wall = isSacreficer && game.effects.find((e) => e.type === 'stoneWall' && e.owner === piece.color)
  const usable = game.selected === piece.square && (isSacreficer ? game.stoneWallAvailable : game.abilities.length > 0)
  const state = wall ? `Stone Wall active · ${wall.turns} enemy turns remaining`
    : effect('frozen') ? 'Frozen'
    : wait ? `Ready in ${wait} of ${colorNames[piece.color]}’s turns`
    : piece.reborn ? 'Already used'
    : def.abilityType !== 'active' ? 'Works automatically'
    : isSacreficer && game.stoneWallAvailable ? 'King can castle with this rook'
    : isSacreficer ? 'Available only when the King can castle with this rook'
    : usable ? 'Available now' : 'Not available in this position'
  return (
    <section aria-label="Piece details" className="panel p-3">
      <img src={def.art} alt="" className="float-right ml-2 h-24 rounded" />
      <h2 className="font-display text-xl text-gold">{def.name}</h2>
      <p>{def.description}</p>
      <p className="text-sm opacity-80">{def.rarity}. Replaces a {pieceNames[def.class]}. Moves: {def.movement}.</p>
      <p className="mt-2"><strong>{def.ability}</strong> ({def.abilityType}): {def.abilityText}</p>
      <p className="text-sm">{def.cooldown ? `Cooldown ${def.cooldown}. ` : ''}{def.maxUses ? `Uses: ${def.maxUses}. ` : ''}{state}</p>
      {usable && (
        <Button onClick={game.activate} className={isSacreficer ? 'stone-wall-button' : ''}>
          {isSacreficer ? 'Castle & Raise Stone Wall' : game.picks ? 'Cancel ability' : `Use ${def.ability}`}
        </Button>
      )}
      {game.picks && <p className="text-cyan-300">Choose a highlighted square.</p>}
    </section>
  )
}
