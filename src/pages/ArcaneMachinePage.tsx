import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { useAuth } from '../hooks/useAuth'
import { useEconomy } from '../hooks/useEconomy'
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

function price(option: ArcaneOption) {
  if (!option.price) return 'Free'
  return <>{option.price.toLocaleString('en')} <CurrencyIcon currency={option.price_currency!} /></>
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

function rewardText(reward: ArcaneReward) {
  if (reward.duplicate) return `Duplicate converted to ${reward.compensation ?? 0} fragments`
  if (reward.kind === 'piece') return 'Added to your piece collection'
  if (reward.kind === 'cosmetic') return 'Added to your piece cosmetics'
  if (reward.kind === 'collectible') return 'Added to your Arcane collection'
  return `${reward.amount ?? 0} ${cap(reward.kind)} added to your balance`
}

export function ArcaneMachinePage() {
  const userId = useAuth().session!.user.id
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
        <p className="arcane-eyebrow">NotChess · Arcane Rewards</p>
        <h1 className="font-display text-4xl text-gold sm:text-5xl">The Arcane Machine</h1>
        <p>Offer fragments or gems to the machine. The server seals each reward before the wheel begins to turn.</p>
      </header>

      <section className="arcane-balances" aria-label="Your balances">
        <span><CurrencyIcon currency="gems" /> <strong>{wallet?.gems.toLocaleString('en') ?? '…'}</strong> Gems</span>
        <span><CurrencyIcon currency="fragments" /> <strong>{wallet?.fragments.toLocaleString('en') ?? '…'}</strong> Fragments</span>
      </section>

      {error && <p role="alert" className="arcane-error">{error}</p>}

      <section className={`arcane-machine ${phase === 'spinning' ? 'arcane-machine--spinning' : ''}`} aria-label="Spinning reward machine">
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
          <p>{phase === 'spinning' ? 'The fates are turning…' : 'Choose your offering'}</p>
        </div>
      </section>

      <section className="arcane-options" aria-label="Spin options">
        {!options && <p role="status">Attuning the machine…</p>}
        {options?.map((option) => {
          const currencyBalance = option.price_currency ? wallet?.[option.price_currency] : undefined
          const limitReached = option.daily_limit != null && useCount(option.id) >= option.daily_limit
          return (
            <article key={option.id} className={`arcane-option arcane-option--${option.id}`}>
              <div>
                <h2>{option.name}</h2>
                <p>{option.description}</p>
                <strong className="arcane-option__price">{price(option)}</strong>
                {option.daily_limit != null && <small>{limitReached ? 'Daily spin used' : `${option.daily_limit - useCount(option.id)} free spin available · resets at UTC midnight`}</small>}
                {option.price_currency && currencyBalance != null && currencyBalance < option.price && <small className="text-red-300">Not enough {cap(option.price_currency)}.</small>}
              </div>
              <Button variant="gold" className="arcane-spin-button" disabled={spinDisabled(option)} aria-busy={busy === option.id}
                onClick={() => spin(option)}>
                {busy === option.id ? 'Opening…' : phase === 'spinning' ? 'Spinning…' : 'SPIN'}
              </Button>
            </article>
          )
        })}
      </section>

      <section className="arcane-odds panel p-4">
        <div>
          <p className="arcane-eyebrow">The machine’s current odds</p>
          <h2 className="font-display text-2xl text-gold">Every spin uses the same published pool</h2>
        </div>
        <ul className="arcane-odds__list">
          {odds.map(({ rarity, pct }) => (
            <li key={rarity} className={RARITY_COLOR[rarity]?.split(' ')[1]}>
              <span>{cap(rarity)}</span><strong>{pct.toFixed(2)}%</strong>
            </li>
          ))}
          {!odds.length && <li>Odds are loading…</li>}
        </ul>
        <p className="text-xs opacity-70">The server chooses the reward securely before any animation plays. Duplicate pieces, cosmetics and collectibles convert to rarity-based fragments.</p>
      </section>

      <section className="arcane-collection panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><p className="arcane-eyebrow">Your rewards</p><h2 className="font-display text-2xl text-gold">Arcane Collection</h2></div>
          <span className="text-sm">{ownedCount} collected</span>
        </div>
        <ul className="arcane-collection__list">
          {arcaneItems.owned.map((id) => {
            const item = arcaneItems.catalog.find((prize) => prize.id === id)
            return item && <li key={id}><span className="arcane-collection__icon">✦</span><strong>{item.name}</strong><span>{cap(item.kind.replace('_', ' '))} · {cap(item.rarity)}</span></li>
          })}
          {ownedPieces.slice(0, 5).map((id) => {
            const piece = CATALOG.find((item) => item.id === id)
            return piece && <li key={id}><span className="arcane-collection__icon">♟</span><strong>{piece.name}</strong><span>Special piece · {cap(piece.rarity)}</span></li>
          })}
          {ownedCosmetics.slice(0, 5).map((id) => <li key={id}><span className="arcane-collection__icon">◈</span><strong>{id.replaceAll('_', ' ')}</strong><span>Piece cosmetic</span></li>)}
          {!ownedCount && <li className="opacity-70">Your first machine reward will appear here.</li>}
        </ul>
      </section>

      <section className="arcane-history panel p-4">
        <h2 className="font-display text-2xl text-gold">Recent spins</h2>
        <ul>
          {history.map((spin) => (
            <li key={spin.id}>
              <span className={`arcane-history__rarity arcane-history__rarity--${spin.reward.rarity.toLowerCase()}`} aria-hidden="true">✦</span>
              <span><strong>{spin.reward.name}</strong><small>{options?.find((option) => option.id === spin.option_id)?.name ?? spin.option_id} · {new Date(spin.created_at).toLocaleString()}</small></span>
              {spin.claimed_at
                ? <span className="text-green-300">Claimed</span>
                : <Button disabled={Boolean(current)} onClick={() => reopenSpin(spin)}>Reveal &amp; claim</Button>}
            </li>
          ))}
          {!history.length && <li className="opacity-70">Your spin history will appear here.</li>}
        </ul>
      </section>

      {current && phase === 'reveal' && (
        <Dialog title={current.claimed ? 'Reward claimed' : 'The machine has chosen'} onCancel={closeReveal} cancelLabel={current.claimed ? 'Done' : 'Close'}>
          <div className={`arcane-reward-reveal arcane-reward-reveal--${current.reward.rarity.toLowerCase()}`}>
            <span className="arcane-reward-reveal__spark arcane-reward-reveal__spark--one">✧</span>
            <span className="arcane-reward-reveal__spark arcane-reward-reveal__spark--two">✦</span>
            <PrizeArt reward={current.reward} />
            <p className="arcane-eyebrow">{cap(current.reward.rarity)} reward</p>
            <h2>{current.reward.name}</h2>
            <p>{current.reward.description}</p>
            {current.claimed && <p role="status" className="text-green-300">{rewardText(current.reward)}</p>}
            {!current.claimed && <Button variant="gold" className="arcane-claim-button" disabled={Boolean(busy)} onClick={claim}>
              {busy === 'claim' ? 'Adding to inventory…' : 'CLAIM REWARD'}
            </Button>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
