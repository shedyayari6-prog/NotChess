import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { CATALOG, CLASS_NAMES, type CatalogPiece } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { loadCollection, type Owned } from '../services/account'
import { browse, FILTERS, SORTS } from '../utils/collection'

const Art = ({ p }: { p: CatalogPiece }) => (
  <div className="mx-auto h-32 w-24">
    {p.isSpecial ? <img src={p.art} alt="" className="h-full w-full object-contain" /> : <PieceIcon type={p.class} color="w" />}
  </div>
)

export function CollectionPage() {
  const id = useAuth().session!.user.id
  const [owned, setOwned] = useState<Owned[]>()
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('Name')
  const [openId, setOpenId] = useState<string>()
  const load = () => { setError(''); loadCollection(id).then(setOwned, (e: Error) => setError(e.message)) }
  useEffect(load, [id])

  if (error) return <div role="alert"><p>Your collection could not load: {error}</p><Button onClick={load}>Try again</Button></div>
  if (!owned) return <p role="status">Loading collection…</p>
  const mine = (p: CatalogPiece) => owned.find((o) => o.piece_id === p.id)
  const open = CATALOG.find((p) => p.id === openId)
  const list = browse(filter, sort)
  const select = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <label>{label}{' '}
      <select value={value} onChange={(e) => set(e.target.value)} className="rounded border border-purple bg-surface p-2">
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  )

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">Collection</h1>
      <div className="flex flex-wrap gap-4">{select('Show', filter, setFilter, FILTERS)}{select('Sort by', sort, setSort, SORTS)}</div>
      {!list.length && <p>No {filter.toLowerCase()} pieces exist yet.</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpenId(p.id)} className="h-full w-full cursor-pointer rounded-lg border border-purple-dark bg-surface p-2 hover:border-gold">
              <span className={mine(p) ? '' : 'opacity-40 grayscale'}><Art p={p} /></span>
              <strong className="block">{p.name}{p.isSpecial && <span className="text-gold" title="Special piece"> ★</span>}</strong>
              <span className="block text-sm">{p.rarity} {CLASS_NAMES[p.class]}</span>
              <span className="block text-sm text-gold">{mine(p) ? `Owned × ${mine(p)!.quantity}` : 'Locked'}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div role="dialog" aria-modal aria-label={open.name} className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/70 p-4" onKeyDown={(e) => e.key === 'Escape' && setOpenId(undefined)}>
          <div className="max-h-full w-full max-w-md space-y-2 overflow-y-auto rounded-xl border border-gold bg-surface p-4">
            <Art p={open} />
            <h2 className="font-display text-2xl text-gold">{open.name}</h2>
            <p>{open.description}</p>
            <p>{open.rarity}, {CLASS_NAMES[open.class]} class</p>
            <p>Movement: {open.movement}</p>
            {open.isSpecial && <p><strong>{open.ability}</strong> ({open.abilityType}{open.cooldown ? `, cooldown ${open.cooldown}` : ''}): {open.abilityText}</p>}
            <p>{mine(open) ? `You own ${mine(open)!.quantity}, from ${mine(open)!.acquisition_source} on ${new Date(mine(open)!.acquired_at).toLocaleDateString()}.` : 'Locked. Rewards that unlock it are coming later.'}</p>
            <Button autoFocus onClick={() => setOpenId(undefined)}>Close</Button>
          </div>
        </div>
      )}
    </div>
  )
}
