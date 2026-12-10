import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { PackReveal } from '../components/economy/PackReveal'
import { useEconomy } from '../hooks/useEconomy'
import { buyCosmetic, loadOdds, loadOwnedCosmetics, loadPacks, loadRarityValues, openPack, type Odds, type PackResult, type PackType, type RarityValue } from '../services/economy'
import { cap, newKey, price, RARITY_COLOR } from '../utils/economy'

export function ShopPage() {
  const { wallet, setWallet, cosmetics } = useEconomy()
  const [packs, setPacks] = useState<PackType[]>()
  const [rarities, setRarities] = useState<RarityValue[]>([])
  const [owned, setOwned] = useState<string[]>([])
  const [odds, setOdds] = useState<Record<string, Odds[]>>({})
  const [shownOdds, setShownOdds] = useState<string>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<PackResult>()
  const keys = useRef<Record<string, string>>({})   // one key per pending intent; a retry after a network error reuses it

  useEffect(() => {
    Promise.all([loadPacks(), loadRarityValues(), loadOwnedCosmetics()]).then(([p, r, o]) => { setPacks(p); setRarities(r); setOwned(o) }, (e: Error) => setError(e.message))
  }, [])
  const afford = (cur: 'gold' | 'gems' | null, n: number | null) => n == null || (wallet != null && (cur === 'gems' ? wallet.gems : wallet.gold) >= n)
  const run = async (id: string, job: () => Promise<void>) => {
    if (busy) return
    setBusy(id); setError('')
    try { await job() } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }
  const open = (p: PackType) => run(p.id, async () => {
    const key = (keys.current[p.id] ??= newKey())
    const r = await openPack(p.id, key)
    delete keys.current[p.id]
    setWallet(r.wallet); setResult(r)
  })
  const toggleOdds = (id: string) => {
    setShownOdds((cur) => (cur === id ? undefined : id))
    if (!odds[id]) loadOdds(id).then((o) => setOdds((m) => ({ ...m, [id]: o })), (e: Error) => setError(e.message))
  }
  const buy = (id: string) => run(id, async () => { setWallet(await buyCosmetic(id)); setOwned((o) => [...o, id]) })

  return (
    <div className="space-y-6" style={{ backgroundImage: 'linear-gradient(rgba(16,16,20,.88),rgba(16,16,20,.95)), url(/assets/backgrounds/shop_background.png)', backgroundSize: 'cover' }}>
      <h1 className="font-display text-3xl text-gold">Shop</h1>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{error}</p>}
      <section aria-labelledby="packs" className="space-y-3">
        <h2 id="packs" className="font-display text-2xl">Reward packs</h2>
        {!packs && !error && <p role="status">Loading…</p>}
        <ul className="grid gap-3 sm:grid-cols-3">
          {packs?.map((p) => (
            <li key={p.id} className={`space-y-2 rounded-lg border-2 bg-surface p-3 ${p.tier === 'premium' ? 'border-gold' : 'border-purple-dark'}`}>
              <h3 className="font-display text-xl">{p.name}</h3>
              <p className="text-sm">{p.cards} {p.cards === 1 ? 'piece' : 'pieces'} · {price(p.price, p.price_currency)}{p.tier === 'free' && ' · once a day'}</p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={Boolean(busy) || !afford(p.price_currency, p.price)} onClick={() => open(p)}>{busy === p.id ? 'Opening…' : 'Open'}</Button>
                <Button aria-expanded={shownOdds === p.id} onClick={() => toggleOdds(p.id)}>Odds</Button>
              </div>
              {!afford(p.price_currency, p.price) && <p className="text-sm text-red-300">Not enough {p.price_currency === 'gems' ? 'Gems' : 'Gold'}.</p>}
              {shownOdds === p.id && (
                <div className="text-sm">
                  {!odds[p.id] ? 'Loading…' : (
                    <table className="w-full"><caption className="sr-only">Chance per piece</caption>
                      <tbody>{odds[p.id].map((o) => <tr key={o.rarity}><td className={RARITY_COLOR[o.rarity]?.split(' ')[1]}>{cap(o.rarity)}</td><td className="text-right font-mono">{o.pct}%</td></tr>)}</tbody>
                    </table>
                  )}
                  <p className="mt-1 text-slate-300">Rarities with no pieces yet are skipped. Duplicates become fragments: {rarities.map((r) => `${cap(r.rarity)} ${r.dupe_fragments}`).join(', ')}.</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="skins" className="space-y-3">
        <h2 id="skins" className="font-display text-2xl">Piece skins</h2>
        <p className="text-sm">Skins change colours only, never movement or abilities. <Link to="/cosmetics" className="text-gold underline">Your cosmetics</Link></p>
        <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {cosmetics.map((c) => (
            <li key={c.id} className="space-y-1 rounded-lg border border-purple-dark bg-surface p-3">
              <strong>{c.name}</strong> <span className={`text-sm ${RARITY_COLOR[c.rarity]?.split(' ')[1]}`}>{cap(c.rarity)}</span>
              <p className="text-sm">{c.description}</p>
              {owned.includes(c.id) ? <p className="text-gold">Owned</p>
                : <Button disabled={Boolean(busy) || !afford(c.price_currency, c.price)} onClick={() => buy(c.id)}>Buy · {price(c.price, c.price_currency)}</Button>}
            </li>
          ))}
        </ul>
      </section>
      {result && <PackReveal rewards={result.rewards} replayed={result.replayed} onClose={() => setResult(undefined)} />}
    </div>
  )
}
