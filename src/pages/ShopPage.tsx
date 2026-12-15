import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { PackReveal } from '../components/economy/PackReveal'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { PieceIcon } from '../components/chess/PieceIcon'
import { useEconomy } from '../hooks/useEconomy'
import { buyCosmetic, loadOdds, loadOwnedCosmetics, loadPacks, loadRarityValues, openPack, type Odds, type PackResult, type PackType, type RarityValue } from '../services/economy'
import type { Kind } from '../engine/types'
import { CATALOG, CLASS_NAMES } from '../data/catalog'
import { cap, newKey, price, RARITY_COLOR, safeImageUrl, safePalette } from '../utils/economy'

const PACK_ART: Record<PackType['tier'], string> = {
  free: '/assets/commun.png',
  standard: '/assets/Packs%20NotChess%20commun,%20rare%20et%20l%C3%A9gendaire.png',
  premium: '/assets/l%C3%A9gendaire.png',
}

export function ShopPage() {
  const { wallet, setWallet, cosmetics, skinError } = useEconomy()
  const [packs, setPacks] = useState<PackType[]>()
  const [rarities, setRarities] = useState<RarityValue[]>([])
  const [owned, setOwned] = useState<string[]>([])
  const [odds, setOdds] = useState<Record<string, Odds[]>>({})
  const [shownOdds, setShownOdds] = useState<string>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<PackResult>()
  const keys = useRef<Record<string, string>>({})   // one key per pending intent; a retry after a network error reuses it
  const inFlight = useRef(false)

  useEffect(() => {
    Promise.all([loadPacks(), loadRarityValues(), loadOwnedCosmetics()]).then(([p, r, o]) => { setPacks(p); setRarities(r); setOwned(o) }, (e: Error) => setError(e.message))
  }, [])
  const afford = (cur: 'gold' | 'gems' | null, n: number | null) => n == null || (wallet != null && (cur === 'gems' ? wallet.gems : wallet.gold) >= n)
  const run = async (id: string, job: () => Promise<void>) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(id); setError('')
    try { await job() } catch (e) { setError((e as Error).message) } finally { setBusy('') }
    inFlight.current = false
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
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-gold">Shop</h1>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{error}</p>}
      {skinError && <p role="alert" className="rounded border border-red-500 p-2">{skinError}</p>}
      {error && Object.keys(keys.current).length > 0 && <p role="status" className="text-sm text-slate-200">Retrying this pack reuses the same request, so a completed opening will not charge you twice.</p>}
      <section aria-labelledby="packs" className="space-y-3">
        <h2 id="packs" className="font-display text-2xl">Reward packs</h2>
        {!packs && !error && <p role="status">Loading…</p>}
        <ul className="grid gap-3 sm:grid-cols-3">
          {packs?.map((p) => (
            <li key={p.id} className={`pack-shop-card pack-shop-card--${p.tier}`}>
              <div className="pack-shop-art">
                <span className="pack-shop-orbit" aria-hidden="true" />
                <img className="pack-shop-image" src={PACK_ART[p.tier]} alt={`${p.name} pack artwork`} decoding="async" />
              </div>
              <div className="pack-shop-content">
                <p className="pack-tier-label">{cap(p.tier)} · {p.cards} {p.cards === 1 ? 'reward' : 'rewards'}</p>
                <h3 className="font-display text-2xl">{p.name}</h3>
                <p className="text-sm text-slate-200">{p.price == null ? 'A daily gift, free to open.' : `A sealed cache of ${p.cards} collectible ${p.cards === 1 ? 'piece' : 'pieces'}.`}</p>
                <p className="pack-price">{p.price != null && p.price_currency && <CurrencyIcon currency={p.price_currency} />}{price(p.price, p.price_currency)}{p.tier === 'free' && ' · once a day'}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="gold" className="pack-open-button" aria-label={`Open ${p.name}`} aria-busy={busy === p.id}
                    disabled={Boolean(busy) || !afford(p.price_currency, p.price)} onClick={() => open(p)}>
                    {busy === p.id ? 'Opening securely…' : 'Open pack'}
                  </Button>
                  <Button aria-expanded={shownOdds === p.id} aria-controls={`odds-${p.id}`} onClick={() => toggleOdds(p.id)}>
                    {shownOdds === p.id ? 'Hide odds' : 'Contents & odds'}
                  </Button>
                </div>
                {!afford(p.price_currency, p.price) && <p className="text-sm text-red-300">Not enough {p.price_currency === 'gems' ? 'Gems' : 'Gold'}.</p>}
                {shownOdds === p.id && (
                  <div id={`odds-${p.id}`} className="pack-odds">
                    <h4 className="font-bold">Possible rarities · probability</h4>
                    {!odds[p.id] ? <p role="status">Loading odds…</p> : (
                      <table className="w-full"><caption className="sr-only">Chance per piece</caption>
                        <tbody>{odds[p.id].map((o) => <tr key={o.rarity}><td className={RARITY_COLOR[o.rarity]?.split(' ')[1]}>{cap(o.rarity)}</td><td className="text-right font-mono">{o.pct}%</td></tr>)}</tbody>
                      </table>
                    )}
                    <p className="mt-1 text-xs text-slate-300">Only rarities with available pieces are listed. Duplicates convert to fragments: {rarities.map((r) => `${cap(r.rarity)} ${r.dupe_fragments}`).join(' · ')}.</p>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="skins" className="space-y-3">
        <h2 id="skins" className="font-display text-2xl">Piece skins</h2>
        <p className="text-sm">Skins change appearance only, never movement or abilities. <Link to="/cosmetics" className="text-gold underline">Customize your pieces</Link></p>
        <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {cosmetics.filter((cosmetic) => cosmetic.active && cosmetic.unlock_method === 'shop').map((c) => {
            const previewPiece = c.target_piece === '*'
              ? CATALOG.find((piece) => piece.id === 'king')!
              : CATALOG.find((piece) => piece.id === c.target_piece)!
            const preview = {
              id: c.id, name: c.name, imageUrl: safeImageUrl(c.image_url) ?? null,
              palette: safePalette(c.palette) ?? null,
            }
            return (
            <li key={c.id} className="space-y-1 rounded-lg border border-purple-dark bg-surface p-3">
              <div className="mx-auto grid size-20 place-items-center rounded-lg border border-gold/40 bg-black/25 p-2">
                <PieceIcon type={previewPiece.class} color="w" special={previewPiece.isSpecial ? previewPiece.id as Kind : undefined} visual={preview} />
              </div>
              <strong>{c.name}</strong> <span className={`text-sm ${RARITY_COLOR[c.rarity]?.split(' ')[1]}`}>{cap(c.rarity)}</span>
              <p className="text-sm">{c.description}</p>
              <p className="text-xs text-slate-400">{c.target_piece === '*' ? (c.image_url ? 'All pieces' : 'All standard pieces') : `For ${previewPiece.isSpecial ? previewPiece.name : CLASS_NAMES[previewPiece.class]}`}</p>
              {owned.includes(c.id) ? <p className="text-gold">Owned</p>
                : <Button disabled={Boolean(busy) || !afford(c.price_currency, c.price)} onClick={() => buy(c.id)}>Buy · <CurrencyIcon currency={c.price_currency} /> {price(c.price, c.price_currency)}</Button>}
            </li>
          )})}
        </ul>
        {!cosmetics.some((cosmetic) => cosmetic.active && cosmetic.unlock_method === 'shop') && <p>No skins are currently available in the shop.</p>}
      </section>
      {result && <PackReveal rewards={result.rewards} replayed={result.replayed}
        packArtwork={PACK_ART[packs?.find((p) => p.id === result.pack)?.tier ?? 'standard']}
        onClose={() => setResult(undefined)} />}
    </div>
  )
}
