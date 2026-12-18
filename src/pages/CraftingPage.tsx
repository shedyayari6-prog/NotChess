import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { Art } from '../components/economy/PieceArt'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { CATALOG } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n } from '../i18n'
import { loadCollection } from '../services/account'
import { craftPiece, loadRarityValues, type RarityValue } from '../services/economy'
import { RARITY_COLOR } from '../utils/economy'

export function CraftingPage() {
  const id = useAuth().session!.user.id
  const { wallet, setWallet } = useEconomy()
  const { t, tx, n, rarity } = useI18n()
  const [owned, setOwned] = useState<Set<string>>()
  const [values, setValues] = useState<RarityValue[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState('')
  useEffect(() => {
    Promise.all([loadCollection(id), loadRarityValues()]).then(([c, v]) => { setOwned(new Set(c.map((o) => o.piece_id))); setValues(v) }, (e: Error) => setError(e.message))
  }, [id])
  const craft = async (piece: string, currency: 'fragments' | 'gold') => {
    if (busy) return
    setBusy(piece); setError(''); setDone('')
    try {
      setWallet(await craftPiece(piece, currency))
      setOwned((o) => new Set(o).add(piece)); setDone(t('crafting.added', { name: tx(CATALOG.find((p) => p.id === piece)?.name ?? piece) }))
    } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }
  if (!owned) return error ? <p role="alert">{tx(error)}</p> : <p role="status">{t('common.loading')}</p>
  const missing = CATALOG.filter((p) => !owned.has(p.id))
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">{t('crafting.title')}</h1>
      <p>{t('currency.fragments')}: <strong className="text-sky-300"><CurrencyIcon currency="fragments" /> {wallet ? n(wallet.fragments) : '…'}</strong>. {t('crafting.intro')}</p>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{tx(error)}</p>}
      {done && <p role="status" className="rounded border border-gold p-2">{done}</p>}
      {!missing.length && <p>{t('crafting.all')}</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {missing.map((p) => {
          const v = values.find((r) => r.rarity === p.rarity.toLowerCase())
          return (
            <li key={p.id} className={`space-y-1 rounded-lg border-2 bg-surface p-2 text-center ${RARITY_COLOR[p.rarity.toLowerCase()]?.split(' ')[0]}`}>
              <Art p={p} />
              <strong>{tx(p.name)}</strong>
              <span className="block text-sm">{rarity(p.rarity)}</span>
              {v && (
                <div className="flex flex-col gap-1">
                  <Button disabled={Boolean(busy) || (wallet?.fragments ?? 0) < v.craft_fragments} onClick={() => craft(p.id, 'fragments')}><CurrencyIcon currency="fragments" /> {n(v.craft_fragments)}</Button>
                  <Button disabled={Boolean(busy) || (wallet?.gold ?? 0) < v.craft_gold} onClick={() => craft(p.id, 'gold')}><CurrencyIcon currency="gold" /> {n(v.craft_gold)}</Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
