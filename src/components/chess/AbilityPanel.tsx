import { CLASS_NAMES } from '../../data/catalog'
import { PIECES } from '../../engine/pieces'
import { useI18n } from '../../i18n'
import type { Ability, Snapshot, Square } from '../../engine/types'
import { Button } from '../Button'

interface Props {
  game: Snapshot & {
    inspected?: Square; selected?: Square; picks?: Square[]; abilities: Ability[]; activate: () => void
    stoneWallAvailable?: boolean
  }
}

export function AbilityPanel({ game }: Props) {
  const { t, tx, rarity } = useI18n()
  const piece = game.pieces.find((p) => p.square === game.inspected)
  if (!piece?.special) return null
  const def = PIECES[piece.special]
  const effect = (type: string) => game.effects.find((e) => e.pieceId === piece.id && e.type === type)
  const wait = effect('cooldown')?.turns
  const isSacreficer = piece.special === 'sacreficer'
  const wall = isSacreficer && game.effects.find((e) => e.type === 'stoneWall' && e.owner === piece.color)
  const usable = game.selected === piece.square && (isSacreficer ? game.stoneWallAvailable : game.abilities.length > 0)
  const state = wall ? t('ability.wallActive', { count: wall.turns })
    : effect('frozen') ? t('ability.frozen')
    : wait ? t('ability.readyIn', { turns: wait, color: t(`color.${piece.color}`) })
    : piece.reborn ? t('ability.used')
    : def.abilityType !== 'active' ? t('ability.auto')
    : isSacreficer && game.stoneWallAvailable ? t('ability.canCastle')
    : isSacreficer ? t('ability.castleOnly')
    : usable ? t('ability.available') : t('ability.unavailable')
  return (
    <section aria-label={t('ability.details')} className="panel p-3">
      <img src={def.art} alt="" className="float-end ms-2 h-24 rounded" />
      <h2 className="font-display text-xl text-gold">{tx(def.name)}</h2>
      <p>{tx(def.description)}</p>
      <p className="text-sm opacity-80">{t('ability.replaces', { rarity: rarity(def.rarity), piece: tx(CLASS_NAMES[def.class]), movement: tx(def.movement) })}</p>
      <p className="mt-2"><strong>{tx(def.ability)}</strong> ({tx(def.abilityType)}): {tx(def.abilityText)}</p>
      <p className="text-sm">{def.cooldown ? `${t('ability.cooldown', { n: def.cooldown })} ` : ''}{def.maxUses ? `${t('ability.uses', { n: def.maxUses })} ` : ''}{state}</p>
      {usable && (
        <Button onClick={game.activate} className={isSacreficer ? 'stone-wall-button' : ''}>
          {isSacreficer ? t('ability.castleWall') : game.picks ? t('ability.cancel') : t('ability.use', { ability: tx(def.ability) })}
        </Button>
      )}
      {game.picks && <p className="text-cyan-300">{t('ability.choose')}</p>}
    </section>
  )
}
