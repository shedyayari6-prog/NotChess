import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { useAuth } from '../hooks/useAuth'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n, type I18n } from '../i18n'
import { loadCollection } from '../services/account'
import {
  claimArcaneReward, loadArcaneCollectibles, loadArcaneDailyUses, loadArcaneHistory, loadArcaneMachine,
  loadOwnedCosmetics, spinArcaneMachine, type ArcaneCollectible, type ArcaneHistory, type ArcaneOption,
  type ArcanePrize, type ArcaneReward, type ArcaneSpin,
} from '../services/economy'
import { play, type Sound } from '../lib/sound'
import { newKey, cap, RARITY_COLOR } from '../utils/economy'
import { CATALOG } from '../data/catalog'

type Phase = 'idle' | 'spinning' | 'reveal'
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical']
const revealSound = (rarity: string): Sound => {
  const key = rarity.toLowerCase()
  return key === 'uncommon' ? 'packRevealUncommon'
    : key === 'rare' ? 'packRevealRare'
      : key === 'epic' ? 'packRevealEpic'
        : key === 'legendary' ? 'packRevealLegendary'
          : key === 'mythical' ? 'packRevealMythical' : 'packRevealCommon'
}

function price(option: ArcaneOption, { t, n }: I18n) {
  if (!option.price) return t('shop.free')
  return <>{n(option.price)} <CurrencyIcon currency={option.price_currency!} /></>
}

function PrizeArt({ reward }: { reward: ArcaneReward }) {
  const piece = reward.kind === 'piece' ? CATALOG.find((item) => item.id === reward.rewardId) : undefined
  if (piece) return <div className="arcane-prize-piece"><img src={piece.art} alt="" /></div>
  const symbol = reward.kind === 'gems' ? '◆'
    : reward.kind === 'fragments' ? '✧'
      : reward.kind === 'cosmetic' ? '◈'
        : reward.kind === 'collectible' ? '✦' : '✧'
  return <div className="arcane-prize-symbol" aria-hidden="true">{symbol}</div>
}

function rewardText(reward: ArcaneReward, { t, n, tx }: I18n) {
  if (reward.duplicate) return t('arcane.dupConverted', { n: reward.compensation ?? 0 })
  if (reward.kind === 'piece') return t('arcane.addedPiece')
  if (reward.kind === 'cosmetic') return t('arcane.addedCosmetic')
  if (reward.kind === 'collectible') return t('arcane.addedCollectible')
  return t('arcane.addedBalance', { amount: n(reward.amount ?? 0), kind: tx(cap(reward.kind)) })
}

export function ArcaneMachinePage() {
  const userId = useAuth().session!.user.id
  const i18n = useI18n()
  const { t, tx, n, rarity: rarityName, dateTime } = i18n
  const { wallet, setWallet, refresh } = useEconomy()
  const [options, setOptions] = useState<ArcaneOption[]>()
  const [prizes, setPrizes] = useState<ArcanePrize[]>([])
  const [history, setHistory] = useState<ArcaneHistory[]>([])
  const [dailyUses, setDailyUses] = useState<Record<string, number>>({})
  const [arcaneItems, setArcaneItems] = useState<{ catalog: ArcaneCollectible[]; owned: string[] }>({ catalog: [], owned: [] })
  const [ownedPieces, setOwnedPieces] = useState<string[]>([])
  const [ownedCosmetics, setOwnedCosmetics] = useState<string[]>([])
  const [current, setCurrent] = useState<ArcaneSpin>()
  const [phase, setPhase] = useState<Phase>('idle')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const keys = useRef<Record<string, string>>({})
  const inFlight = useRef(false)

  const refreshHistory = () => loadArcaneHistory().then(setHistory, (e: Error) => setError(e.message))
  useEffect(() => {
    Promise.all([
      loadArcaneMachine(), loadArcaneDailyUses(), loadArcaneHistory(), loadArcaneCollectibles(),
      loadCollection(userId), loadOwnedCosmetics(),
    ]).then(([machine, uses, spins, items, pieces, cosmetics]) => {
      setOptions(machine.options)
      setPrizes(machine.prizes)
      setDailyUses(Object.fromEntries(uses.map((row) => [row.option_id, row.uses])))
      setHistory(spins)
      setArcaneItems(items)
      setOwnedPieces(pieces.map((piece) => piece.piece_id).filter((id) => CATALOG.find((item) => item.id === id)?.isSpecial))
      setOwnedCosmetics(cosmetics)
      const pending = spins.find((spin) => !spin.claimed_at)
      if (pending) {
        setCurrent({
          spinId: pending.id, option: pending.option_id, reward: pending.reward,
          claimed: false, replayed: true, wallet: { gold: 0, gems: 0, fragments: 0 },
        })
        setPhase('reveal')
      }
    }, (e: Error) => setError(e.message))
  }, [userId])

  useEffect(() => {
    if (phase !== 'spinning') return
    play('packCharge')
    const timer = window.setTimeout(() => {
      setPhase('reveal')
      play(revealSound(current?.reward.rarity ?? 'common'))
    }, 4_200)
    return () => window.clearTimeout(timer)
  }, [phase, current?.reward.rarity])

  const totalWeight = prizes.reduce((sum, item) => sum + Number(item.weight), 0)
  const odds = useMemo(() => RARITIES.map((rarity) => ({
    rarity,
    pct: totalWeight ? prizes.filter((item) => item.rarity.toLowerCase() === rarity)
      .reduce((sum, item) => sum + Number(item.weight), 0) / totalWeight * 100 : 0,
  })).filter((item) => item.pct > 0), [prizes, totalWeight])
  const ownedCount = ownedPieces.length + ownedCosmetics.length + arcaneItems.owned.length
  const useCount = (id: string) => dailyUses[id] ?? 0

  const spin = async (option: ArcaneOption) => {
    if (inFlight.current || current || phase !== 'idle') return
    inFlight.current = true
    setBusy(option.id)
    setError('')
    try {
      const key = (keys.current[option.id] ??= newKey())
      const result = await spinArcaneMachine(option.id, key)
      delete keys.current[option.id]
      setWallet(result.wallet)
      refresh()
      setCurrent(result)
      setPhase('spinning')
      if (option.daily_limit) setDailyUses((uses) => ({ ...uses, [option.id]: useCount(option.id) + 1 }))
      void refreshHistory()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
      inFlight.current = false
    }
  }

  const claim = async () => {
    if (!current || current.claimed || inFlight.current) return
    inFlight.current = true
    setBusy('claim')
    setError('')
    try {
      const result = await claimArcaneReward(current.spinId)
      setCurrent((spin) => spin ? { ...spin, reward: result.reward, claimed: true, wallet: result.wallet } : spin)
      setWallet(result.wallet)
      refresh()
      void refreshHistory()
      play('packCollect')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
      inFlight.current = false
    }
  }

  const closeReveal = () => {
    if (current?.claimed) {
      setCurrent(undefined)
      setPhase('idle')
      refreshHistory()
    } else {
      setCurrent(undefined)
      setPhase('idle')
    }
  }
  const reopenSpin = (spin: ArcaneHistory) => {
    if (spin.claimed_at) return
    setCurrent({
      spinId: spin.id, option: spin.option_id, reward: spin.reward,
      claimed: false, replayed: true, wallet: { gold: 0, gems: 0, fragments: 0 },
    })
    setPhase('reveal')
  }

  const spinDisabled = (option: ArcaneOption) => Boolean(busy || current || phase !== 'idle')
    || (option.daily_limit != null && useCount(option.id) >= option.daily_limit)
    || (option.price_currency != null && (!wallet || wallet[option.price_currency] < option.price))

  return (
    <div className="arcane-page">
      <header className="arcane-heading">
        <p className="arcane-eyebrow">{t('arcane.eyebrow')}</p>
        <h1 className="font-display text-4xl text-gold sm:text-5xl">{t('arcane.title')}</h1>
        <p>{t('arcane.intro')}</p>
      </header>

      <section className="arcane-balances" aria-label={t('arcane.balances')}>
        <span><CurrencyIcon currency="gems" /> <strong>{wallet ? n(wallet.gems) : '…'}</strong> {t('currency.gems')}</span>
        <span><CurrencyIcon currency="fragments" /> <strong>{wallet ? n(wallet.fragments) : '…'}</strong> {t('currency.fragments')}</span>
      </section>

      {error && <p role="alert" className="arcane-error">{tx(error)}</p>}

      <section className={`arcane-machine ${phase === 'spinning' ? 'arcane-machine--spinning' : ''}`} aria-label={t('arcane.machine')}>
        <div className="arcane-machine__halo arcane-machine__halo--one" aria-hidden="true" />
        <div className="arcane-machine__halo arcane-machine__halo--two" aria-hidden="true" />
        <div className={`arcane-wheel ${phase === 'spinning' ? 'arcane-wheel--spinning' : ''}`} aria-hidden="true">
          <div className="arcane-wheel__face">
            {Array.from({ length: 8 }, (_, i) => <span key={i} className={`arcane-wheel__rune arcane-wheel__rune--${i}`}>✦</span>)}
            <div className="arcane-crystal"><span>✧</span></div>
          </div>
        </div>
        <span className="arcane-pointer" aria-hidden="true">▼</span>
        <div className="arcane-machine__base">
          <span className="arcane-machine__bolt arcane-machine__bolt--left" />
          <span className="arcane-machine__bolt arcane-machine__bolt--right" />
          <span className="arcane-machine__sigil">✦</span>
          <p>{phase === 'spinning' ? t('arcane.turning') : t('arcane.choose')}</p>
        </div>
      </section>

      <section className="arcane-options" aria-label={t('arcane.options')}>
        {!options && <p role="status">{t('arcane.attuning')}</p>}
        {options?.map((option) => {
          const currencyBalance = option.price_currency ? wallet?.[option.price_currency] : undefined
          const limitReached = option.daily_limit != null && useCount(option.id) >= option.daily_limit
          return (
            <article key={option.id} className={`arcane-option arcane-option--${option.id}`}>
              <div>
                <h2>{tx(option.name)}</h2>
                <p>{tx(option.description)}</p>
                <strong className="arcane-option__price">{price(option, i18n)}</strong>
                {option.daily_limit != null && <small>{limitReached ? t('arcane.dailyUsed') : t('arcane.freeLeft', { count: option.daily_limit - useCount(option.id) })}</small>}
                {option.price_currency && currencyBalance != null && currencyBalance < option.price && <small className="text-red-300">{t('shop.notEnough', { currency: t(`currency.${option.price_currency}`) })}</small>}
              </div>
              <Button variant="gold" className="arcane-spin-button" disabled={spinDisabled(option)} aria-busy={busy === option.id}
                onClick={() => spin(option)}>
                {busy === option.id ? t('arcane.opening') : phase === 'spinning' ? t('arcane.spinning') : t('arcane.spin')}
              </Button>
            </article>
          )
        })}
      </section>

      <section className="arcane-odds panel p-4">
        <div>
          <p className="arcane-eyebrow">{t('arcane.oddsEyebrow')}</p>
          <h2 className="font-display text-2xl text-gold">{t('arcane.oddsTitle')}</h2>
        </div>
        <ul className="arcane-odds__list">
          {odds.map(({ rarity, pct }) => (
            <li key={rarity} className={RARITY_COLOR[rarity]?.split(' ')[1]}>
              <span>{rarityName(rarity)}</span><strong dir="ltr">{pct.toFixed(2)}%</strong>
            </li>
          ))}
          {!odds.length && <li>{t('arcane.oddsLoading')}</li>}
        </ul>
        <p className="text-xs opacity-70">{t('arcane.oddsNote')}</p>
      </section>

      <section className="arcane-collection panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><p className="arcane-eyebrow">{t('arcane.yourRewards')}</p><h2 className="font-display text-2xl text-gold">{t('arcane.collection')}</h2></div>
          <span className="text-sm">{t('arcane.collected', { n: ownedCount })}</span>
        </div>
        <ul className="arcane-collection__list">
          {arcaneItems.owned.map((id) => {
            const item = arcaneItems.catalog.find((prize) => prize.id === id)
            return item && <li key={id}><span className="arcane-collection__icon">✦</span><strong>{tx(item.name)}</strong><span>{tx(cap(item.kind.replace('_', ' ')))} · {rarityName(item.rarity)}</span></li>
          })}
          {ownedPieces.slice(0, 5).map((id) => {
            const piece = CATALOG.find((item) => item.id === id)
            return piece && <li key={id}><span className="arcane-collection__icon">♟</span><strong>{tx(piece.name)}</strong><span>{t('arcane.specialPiece')} · {rarityName(piece.rarity)}</span></li>
          })}
          {ownedCosmetics.slice(0, 5).map((id) => <li key={id}><span className="arcane-collection__icon">◈</span><strong>{tx(id.split('_').map(cap).join(' '))}</strong><span>{t('arcane.pieceCosmetic')}</span></li>)}
          {!ownedCount && <li className="opacity-70">{t('arcane.firstReward')}</li>}
        </ul>
      </section>

      <section className="arcane-history panel p-4">
        <h2 className="font-display text-2xl text-gold">{t('arcane.recent')}</h2>
        <ul>
          {history.map((spin) => (
            <li key={spin.id}>
              <span className={`arcane-history__rarity arcane-history__rarity--${spin.reward.rarity.toLowerCase()}`} aria-hidden="true">✦</span>
              <span><strong>{tx(spin.reward.name)}</strong><small>{tx(options?.find((option) => option.id === spin.option_id)?.name ?? spin.option_id)} · {dateTime(spin.created_at)}</small></span>
              {spin.claimed_at
                ? <span className="text-green-300">{t('common.claimed')}</span>
                : <Button disabled={Boolean(current)} onClick={() => reopenSpin(spin)}>{t('arcane.revealClaim')}</Button>}
            </li>
          ))}
          {!history.length && <li className="opacity-70">{t('arcane.noHistory')}</li>}
        </ul>
      </section>

      {current && phase === 'reveal' && (
        <Dialog title={current.claimed ? t('arcane.rewardClaimed') : t('arcane.chosen')} onCancel={closeReveal} cancelLabel={current.claimed ? t('common.done') : t('common.close')}>
          <div className={`arcane-reward-reveal arcane-reward-reveal--${current.reward.rarity.toLowerCase()}`}>
            <span className="arcane-reward-reveal__spark arcane-reward-reveal__spark--one">✧</span>
            <span className="arcane-reward-reveal__spark arcane-reward-reveal__spark--two">✦</span>
            <PrizeArt reward={current.reward} />
            <p className="arcane-eyebrow">{t('arcane.rarityReward', { rarity: rarityName(current.reward.rarity) })}</p>
            <h2>{tx(current.reward.name)}</h2>
            <p>{tx(current.reward.description)}</p>
            {current.claimed && <p role="status" className="text-green-300">{rewardText(current.reward, i18n)}</p>}
            {!current.claimed && <Button variant="gold" className="arcane-claim-button" disabled={Boolean(busy)} onClick={claim}>
              {busy === 'claim' ? t('arcane.adding') : t('arcane.claim')}
            </Button>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
