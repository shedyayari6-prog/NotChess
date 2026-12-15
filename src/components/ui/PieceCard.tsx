import { CLASS_NAMES, type CatalogPiece } from '../../data/catalog'
import { PieceIcon } from '../chess/PieceIcon'

interface Props {
  piece: CatalogPiece; owned?: boolean; count?: number; selected?: boolean; compact?: boolean
  draggable?: boolean; onClick?: () => void; onDragStart?: (e: React.DragEvent) => void
}

/** Collectible card: rarity frame, art, name ribbon, class and ability summary. */
export function PieceCard({ piece: p, owned = true, count, selected, compact, ...rest }: Props) {
  return (
    <button type="button" aria-label={`${p.name}, ${p.rarity}${owned ? '' : ', locked'}`} {...rest}
      className={`pcard rarity-${p.rarity.toLowerCase()} ${selected ? 'is-selected' : ''} ${owned ? '' : 'is-locked'}`}>
      <span className="card-frame block"><span className="card-body block">
        <span className={`card-art ${compact ? 'compact' : ''}`}>
          {p.isSpecial ? <img src={p.art} alt="" loading="lazy" decoding="async" />
            : <span className="block h-4/5 w-12"><PieceIcon type={p.class} color="w" /></span>}
        </span>
        <span className="ribbon block">{p.name}{p.isSpecial && ' ★'}</span>
        {!compact && (
          <span className="block px-2 py-1 text-xs leading-tight">
            <b className="text-gold">{CLASS_NAMES[p.class]}</b>
            <span className="block opacity-80">{p.isSpecial ? `${p.species ? `${p.species} · ` : ''}${p.ability}${p.cooldown ? ` · ⏳${p.cooldown}` : ''}` : 'Standard'}</span>
          </span>
        )}
        {count !== undefined && owned && <span className="absolute top-1 right-1 rounded-full border-2 border-gold bg-purple-dark px-1.5 text-xs font-extrabold">×{count}</span>}
        {!owned && <span className="absolute top-1 right-1 text-lg">🔒</span>}
      </span></span>
    </button>
  )
}
