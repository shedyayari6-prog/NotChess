import { CATALOG, type CatalogPiece } from '../data/catalog'
import { RARITIES } from '../engine/pieces'

export const FILTERS = ['All', 'Standard', 'Special', ...RARITIES]
export const SORTS = ['Name', 'Rarity', 'Class']
const CLASS_ORDER = 'kqrbnp'

export function browse(filter: string, sort: string, pieces: CatalogPiece[] = CATALOG) {
  const byName = (a: CatalogPiece, b: CatalogPiece) => a.name.localeCompare(b.name)
  return pieces
    .filter((p) => filter === 'All' || (filter === 'Special' ? p.isSpecial : filter === 'Standard' ? !p.isSpecial : p.rarity === filter))
    .sort((a, b) => (sort === 'Rarity' ? RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity)
      : sort === 'Class' ? CLASS_ORDER.indexOf(a.class) - CLASS_ORDER.indexOf(b.class) : 0) || byName(a, b))
}
