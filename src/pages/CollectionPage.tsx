import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { PieceCard } from '../components/ui/PieceCard'
import { CATALOG, CLASS_NAMES, type CatalogPiece } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { loadCollection, type Owned } from '../services/account'
import { browse, FILTERS, SORTS } from '../utils/collection'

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
  const chips = (value: string, set: (v: string) => void, options: string[]) => (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => <button key={o} type="button" className="chip" aria-pressed={value === o} onClick={() => set(o)}>{o}</button>)}
    </div>
  )

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">Collection</h1>
      {chips(filter, setFilter, FILTERS)}
      {chips(sort, setSort, SORTS.map((x) => x))}
      <p className="text-sm opacity-80">Sorted by {sort.toLowerCase()}. {owned.filter((o) => CATALOG.some((p) => p.id === o.piece_id)).length}/{CATALOG.length} pieces collected.</p>
      {!list.length && <p>No {filter.toLowerCase()} pieces exist yet.</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {list.map((p) => (
          <li key={p.id}><PieceCard piece={p} owned={!!mine(p)} count={mine(p)?.quantity} onClick={() => setOpenId(p.id)} /></li>
        ))}
      </ul>
      {open && (
        <div role="dialog" aria-modal aria-label={open.name} className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onKeyDown={(e) => e.key === 'Escape' && setOpenId(undefined)}>
          <div className="panel max-h-full w-full max-w-md animate-[pop-in_0.25s_ease-out] space-y-2 overflow-y-auto p-4">
            <div className="mx-auto w-44"><PieceCard piece={open} owned={!!mine(open)} count={mine(open)?.quantity} /></div>
            <h2 className="font-display text-2xl text-gold">{open.name}</h2>
            <p>{open.description}</p>
            <p>{open.rarity}, {CLASS_NAMES[open.class]} class</p>
            <p>Movement: {open.movement}</p>
            {open.isSpecial && <p><strong>{open.ability}</strong> ({open.abilityType}{open.cooldown ? `, cooldown ${open.cooldown}` : ''}): {open.abilityText}</p>}
            <p>{mine(open) ? `You own ${mine(open)!.quantity}, from ${mine(open)!.acquisition_source} on ${new Date(mine(open)!.acquired_at).toLocaleDateString()}.` : 'Locked. Rewards that unlock it are coming later.'}</p>
            <Button variant="gold" autoFocus onClick={() => setOpenId(undefined)}>Close</Button>
          </div>
        </div>
      )}
    </div>
  )
}
