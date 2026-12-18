import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { PieceCard } from '../components/ui/PieceCard'
import { CATALOG, CLASS_NAMES, type CatalogPiece } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { loadCollection, type Owned } from '../services/account'
import { browse, FILTERS, SORTS } from '../utils/collection'

export function CollectionPage() {
  const id = useAuth().session!.user.id
  const { t, tx, rarity, date } = useI18n()
  const [owned, setOwned] = useState<Owned[]>()
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('Name')
  const [openId, setOpenId] = useState<string>()
  const load = () => { setError(''); loadCollection(id).then(setOwned, (e: Error) => setError(e.message)) }
  useEffect(load, [id])

  if (error) return <div role="alert"><p>{t('collection.loadError', { error: tx(error) })}</p><Button onClick={load}>{t('common.tryAgain')}</Button></div>
  if (!owned) return <p role="status">{t('collection.loading')}</p>
  const mine = (p: CatalogPiece) => owned.find((o) => o.piece_id === p.id)
  const open = CATALOG.find((p) => p.id === openId)
  const list = browse(filter, sort)
  const chips = (value: string, set: (v: string) => void, options: string[]) => (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => <button key={o} type="button" className="chip" aria-pressed={value === o} onClick={() => set(o)}>{tx(o)}</button>)}
    </div>
  )

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">{t('collection.title')}</h1>
      {chips(filter, setFilter, FILTERS)}
      {chips(sort, setSort, SORTS.map((x) => x))}
      <p className="text-sm opacity-80">{t('collection.sorted', { sort: tx(sort).toLowerCase(), owned: owned.filter((o) => CATALOG.some((p) => p.id === o.piece_id)).length, total: CATALOG.length })}</p>
      {!list.length && <p>{t('collection.none', { filter: tx(filter).toLowerCase() })}</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {list.map((p) => (
          <li key={p.id}><PieceCard piece={p} owned={!!mine(p)} count={mine(p)?.quantity} onClick={() => setOpenId(p.id)} /></li>
        ))}
      </ul>
      {open && (
        <div role="dialog" aria-modal aria-label={tx(open.name)} className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onKeyDown={(e) => e.key === 'Escape' && setOpenId(undefined)}>
          <div className="panel max-h-full w-full max-w-md animate-[pop-in_0.25s_ease-out] space-y-2 overflow-y-auto p-4">
            <div className="mx-auto w-44"><PieceCard piece={open} owned={!!mine(open)} count={mine(open)?.quantity} /></div>
            <h2 className="font-display text-2xl text-gold">{tx(open.name)}</h2>
            <p>{tx(open.description)}</p>
            <p>{t('collection.rarityClass', { rarity: rarity(open.rarity), class: tx(CLASS_NAMES[open.class]) })}</p>
            <p>{t('collection.movement', { movement: tx(open.movement) })}</p>
            {open.isSpecial && <p><strong>{tx(open.ability)}</strong> ({tx(open.abilityType ?? '')}{open.cooldown ? `, ${t('ability.cooldownShort', { n: open.cooldown })}` : ''}): {tx(open.abilityText)}</p>}
            <p>{mine(open) ? t('collection.owned', { n: mine(open)!.quantity, source: tx(mine(open)!.acquisition_source), date: date(mine(open)!.acquired_at) }) : t('collection.locked')}</p>
            <Button variant="gold" autoFocus onClick={() => setOpenId(undefined)}>{t('common.close')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
