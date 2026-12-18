import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { PackReveal } from '../components/economy/PackReveal'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { PieceIcon } from '../components/chess/PieceIcon'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n } from '../i18n'
import { buyCosmetic, loadOdds, loadOwnedCosmetics, loadPacks, loadRarityValues, openPack, type Odds, type PackResult, type PackType, type RarityValue } from '../services/economy'
import type { Kind } from '../engine/types'
import { CATALOG, CLASS_NAMES } from '../data/catalog'
import { newKey, price, RARITY_COLOR, safeImageUrl, safePalette } from '../utils/economy'

const PACK_ART: Record<PackType['tier'], string> = {
  free: '/assets/commun.png',
  standard: '/assets/Packs%20NotChess%20commun,%20rare%20et%20l%C3%A9gendaire.png',
  premium: '/assets/l%C3%A9gendaire.png',
}

export function ShopPage() {
  const { wallet, setWallet, cosmetics, skinError } = useEconomy()
  const { t, tx, n, rarity } = useI18n()
  const cost = (amount: number | null, currency: 'gold' | 'gems' | null) => price(amount, currency, { free: t('shop.free'), gems: t('currency.gems'), gold: t('currency.gold') }, n)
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
      <h1 className="font-display text-3xl text-gold">{t('shop.title')}</h1>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{tx(error)}</p>}
      {skinError && <p role="alert" className="rounded border border-red-500 p-2">{tx(skinError)}</p>}
      {error && Object.keys(keys.current).length > 0 && <p role="status" className="text-sm text-slate-200">{t('shop.retryNote')}</p>}
      <section aria-labelledby="packs" className="space-y-3">
        <h2 id="packs" className="font-display text-2xl">{t('shop.packs')}</h2>
        {!packs && !error && <p role="status">{t('common.loading')}</p>}
        <ul className="grid gap-3 sm:grid-cols-3">
          {packs?.map((p) => (
            <li key={p.id} className={`pack-shop-card pack-shop-card--${p.tier}`}>
              <div className="pack-shop-art">
                <span className="pack-shop-orbit" aria-hidden="true" />
                <img className="pack-shop-image" src={PACK_ART[p.tier]} alt={t('shop.packArt', { name: tx(p.name) })} decoding="async" />
              </div>
              <div className="pack-shop-content">
                <p className="pack-tier-label">{t(`tier.${p.tier}`)} · {t('shop.rewards', { count: p.cards })}</p>
                <h3 className="font-display text-2xl">{tx(p.name)}</h3>
                <p className="text-sm text-slate-200">{p.price == null ? t('shop.dailyGift') : t('shop.sealed', { count: p.cards })}</p>
                <p className="pack-price">{p.price != null && p.price_currency && <CurrencyIcon currency={p.price_currency} />}{cost(p.price, p.price_currency)}{p.tier === 'free' && ` · ${t('shop.onceDay')}`}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="gold" className="pack-open-button" aria-label={t('shop.openAria', { name: tx(p.name) })} aria-busy={busy === p.id}
                    disabled={Boolean(busy) || !afford(p.price_currency, p.price)} onClick={() => open(p)}>
                    {busy === p.id ? t('shop.opening') : t('shop.open')}
                  </Button>
                  <Button aria-expanded={shownOdds === p.id} aria-controls={`odds-${p.id}`} onClick={() => toggleOdds(p.id)}>
                    {shownOdds === p.id ? t('shop.hideOdds') : t('shop.showOdds')}
                  </Button>
                </div>
                {!afford(p.price_currency, p.price) && <p className="text-sm text-red-300">{t('shop.notEnough', { currency: p.price_currency === 'gems' ? t('currency.gems') : t('currency.gold') })}</p>}
                {shownOdds === p.id && (
                  <div id={`odds-${p.id}`} className="pack-odds">
                    <h4 className="font-bold">{t('shop.oddsTitle')}</h4>
                    {!odds[p.id] ? <p role="status">{t('shop.oddsLoading')}</p> : (
                      <table className="w-full"><caption className="sr-only">{t('shop.oddsCaption')}</caption>
                        <tbody>{odds[p.id].map((o) => <tr key={o.rarity}><td className={RARITY_COLOR[o.rarity]?.split(' ')[1]}>{rarity(o.rarity)}</td><td dir="ltr" className="text-end font-mono">{o.pct}%</td></tr>)}</tbody>
                      </table>
                    )}
                    <p className="mt-1 text-xs text-slate-300">{t('shop.oddsNote')} {rarities.map((r) => `${rarity(r.rarity)} ${r.dupe_fragments}`).join(' · ')}.</p>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="skins" className="space-y-3">
        <h2 id="skins" className="font-display text-2xl">{t('shop.skins')}</h2>
        <p className="text-sm">{t('shop.skinsNote')} <Link to="/cosmetics" className="text-gold underline">{t('shop.customize')}</Link></p>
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
              <strong>{tx(c.name)}</strong> <span className={`text-sm ${RARITY_COLOR[c.rarity]?.split(' ')[1]}`}>{rarity(c.rarity)}</span>
              <p className="text-sm">{tx(c.description)}</p>
              <p className="text-xs text-slate-400">{c.target_piece === '*' ? (c.image_url ? t('skin.allPieces') : t('skin.allStandard')) : t('skin.for', { piece: tx(previewPiece.isSpecial ? previewPiece.name : CLASS_NAMES[previewPiece.class]) })}</p>
              {owned.includes(c.id) ? <p className="text-gold">{t('common.owned')}</p>
                : <Button disabled={Boolean(busy) || !afford(c.price_currency, c.price)} onClick={() => buy(c.id)}>{t('shop.buy')} <CurrencyIcon currency={c.price_currency} /> {cost(c.price, c.price_currency)}</Button>}
            </li>
          )})}
        </ul>
        {!cosmetics.some((cosmetic) => cosmetic.active && cosmetic.unlock_method === 'shop') && <p>{t('shop.noSkins')}</p>}
      </section>
      {result && <PackReveal rewards={result.rewards} replayed={result.replayed}
        packArtwork={PACK_ART[packs?.find((p) => p.id === result.pack)?.tier ?? 'standard']}
        onClose={() => setResult(undefined)} />}
    </div>
  )
}
