import { PIECES } from '../../engine/pieces'
import type { Ability, Snapshot, Square } from '../../engine/types'
import { Button } from '../Button'
import { colorNames, pieceNames } from './PieceIcon'

interface Props {
  game: Snapshot & {
    inspected?: Square; selected?: Square; picks?: Square[]; abilities: Ability[]; activate: () => void
    ritual?: boolean; ritualAvailable?: boolean; ritualValue?: number; cancelRitual?: () => void
  }
}

export function AbilityPanel({ game }: Props) {
  const piece = game.pieces.find((p) => p.square === game.inspected)
  if (!piece?.special) return null
  const def = PIECES[piece.special]
  const effect = (type: string) => game.effects.find((e) => e.pieceId === piece.id && e.type === type)
  const wait = effect('cooldown')?.turns
  const isSacreficer = piece.special === 'sacreficer'
  const usable = game.selected === piece.square && (isSacreficer ? game.ritualAvailable : game.abilities.length > 0)
  const state = effect('frozen') ? 'Frozen'
    : wait ? `Ready in ${wait} of ${colorNames[piece.color]}’s turns`
    : piece.reborn ? 'Already used'
    : def.abilityType !== 'active' ? 'Works automatically'
    : isSacreficer && game.selected === piece.square && !game.ritualAvailable && !game.ritual ? 'Must be within 4 squares of your King'
    : isSacreficer && !game.selected ? 'Select this piece on its turn to check ritual range'
    : game.ritual ? 'Sacrifice pieces, then choose a valid enemy target'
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
        <Button onClick={game.activate} className={isSacreficer && !game.ritual ? 'sacrifice-button' : ''} aria-pressed={game.ritual}>
          {game.picks || game.ritual ? 'Cancel ability' : `Use ${def.ability}`}
        </Button>
      )}
      {game.picks && <p className="text-cyan-300">Choose a highlighted square.</p>}
      {game.ritual && (
        <div role="status" className="animate-pulse text-purple-200">
          <p>Choose friendly pieces to sacrifice; selected value: {game.ritualValue ?? 0}. Then select a glowing enemy target.</p>
          <p className="text-xs opacity-80">Values: Pawn 1; Knight/Bishop 3; Rook 5; Queen 9.</p>
        </div>
      )}
    </section>
  )
}
