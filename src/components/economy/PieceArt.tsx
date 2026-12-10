import { PieceIcon } from '../chess/PieceIcon'
import type { CatalogPiece } from '../../data/catalog'

export const Art = ({ p }: { p: CatalogPiece }) => (
  <div className="mx-auto h-32 w-24">
    {p.isSpecial ? <img src={p.art} alt="" className="h-full w-full object-contain" /> : <PieceIcon type={p.class} color="w" />}
  </div>
)
