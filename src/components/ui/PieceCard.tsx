import { CLASS_NAMES, type CatalogPiece } from '../../data/catalog'
import { useI18n } from '../../i18n'
import { PieceIcon } from '../chess/PieceIcon'

interface Props {
  piece: CatalogPiece; owned?: boolean; count?: number; selected?: boolean; compact?: boolean
  draggable?: boolean; onClick?: () => void; onDragStart?: (e: React.DragEvent) => void
}

/** Collectible card: rarity frame, art, name ribbon, class and ability summary. */
export function PieceCard({ piece: p, owned = true, count, selected, compact, ...rest }: Props) {
  const { t, tx, rarity } = useI18n()
  return (
    <button type="button" aria-label={`${tx(p.name)}, ${rarity(p.rarity)}${owned ? '' : `, ${t('card.locked')}`}`} {...rest}
      className={`pcard rarity-${p.rarity.toLowerCase()} ${selected ? 'is-selected' : ''} ${owned ? '' : 'is-locked'}`}>
      <span className="card-frame block"><span className="card-body block">
        <span className={`card-art ${compact ? 'compact' : ''}`}>
          {p.isSpecial ? <img src={p.art} alt="" loading="lazy" decoding="async" />
            : <span className="block h-4/5 w-12"><PieceIcon type={p.class} color="w" /></span>}
        </span>
        <span className="ribbon block">{tx(p.name)}{p.isSpecial && ' ★'}</span>
        {!compact && (
          <span className="block px-2 py-1 text-xs leading-tight">
            <b className="text-gold">{tx(CLASS_NAMES[p.class])}</b>
            <span className="block opacity-80">{p.isSpecial ? `${p.species ? `${tx(p.species)} · ` : ''}${tx(p.ability)}${p.cooldown ? ` · ⏳${p.cooldown}` : ''}` : t('card.standard')}</span>
          </span>
        )}
        {count !== undefined && owned && <span className="absolute end-1 top-1 rounded-full border-2 border-gold bg-purple-dark px-1.5 text-xs font-extrabold">×{count}</span>}
        {!owned && <span className="absolute end-1 top-1 text-lg">🔒</span>}
      </span></span>
    </button>
  )
}
