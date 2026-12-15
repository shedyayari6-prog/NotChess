import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { Dialog } from '../components/Dialog'
import { useEconomy } from '../hooks/useEconomy'
import {
  buyNotPawnElite, claimAllNotPawnRewards, claimNotPawnReward, loadNotPawnPass,
  type PassData, type PassLevel, type PassReward, type PassState,
} from '../services/notpawnPass'
import '../styles/NotPawnPass.css'

const GOLDEN_KING_ART = '/assets/NotChess%20Elite%20Pass_%20Golden%20King.png'

const rewardLabel = (reward: PassReward) => {
  if (reward.type === 'collectible' || reward.type === 'cosmetic') return reward.name
  const suffix = reward.type === 'fragments' ? 'Fragments' : reward.type === 'gems' ? 'Gems' : 'Gold'
  return `${reward.amount} ${suffix}`
}

function RewardCard({ reward, season, eliteUnlocked, finalReward, busy, onClaim }: {
  reward: PassReward | null
  season: PassState['season']
  eliteUnlocked: boolean
  finalReward: boolean
  busy: boolean
  onClaim: (level: number, track: 'free' | 'elite') => void
}) {
  if (!reward) return <div className="reward-card reward-card-empty" aria-label="No reward">—</div>

  const theme = season.theme
  const lockedElite = reward.track === 'elite' && !eliteUnlocked
  const seasonExpired = Date.now() > new Date(season.endsAt).getTime()
  const status = reward.claimed ? theme.claimedLabel
    : reward.available ? theme.availableLabel : theme.lockedLabel
  const lockedDescription = lockedElite
    ? (seasonExpired ? theme.expiredEliteText : theme.lockedEliteText).replaceAll('{elite}', theme.eliteLabel)
    : theme.lockedLevelText.replaceAll('{level}', String(reward.level))
  const art = reward.artworkUrl
    ? <img className="reward-art-image" src={reward.artworkUrl} alt="" loading="lazy" />
    : reward.type === 'collectible' || reward.type === 'cosmetic'
      ? <span className="reward-art reward-art-collectible" aria-hidden="true">♟</span>
      : <CurrencyIcon currency={reward.type} className="reward-art reward-currency-icon" />

  return (
    <article
      className={`reward-card ${reward.track === 'elite' ? 'elite-card' : 'free-card'} ${reward.claimed ? 'claimed' : ''} ${reward.available ? 'available' : 'locked'} ${finalReward ? 'final-card' : ''}`}
      aria-label={`Level ${reward.level}, ${theme[reward.track === 'elite' ? 'eliteLabel' : 'freeLabel']} track, ${reward.name}, ${status}`}
    >
      <span className="reward-level">LEVEL {reward.level}</span>
      <span className="reward-status" aria-hidden="true">
        {reward.claimed ? '✓' : reward.available ? '!' : '🔒'}
      </span>
      <span className="reward-art-wrap">{art}</span>
      <strong className="reward-value" title={rewardLabel(reward)}>{rewardLabel(reward)}</strong>
      <span className="reward-description" title={reward.description}>{reward.description}</span>
      {reward.claimed
        ? <span className="reward-action claimed-action">{theme.claimedLabel}</span>
        : reward.available
          ? <Button className="reward-action" disabled={busy} onClick={() => onClaim(reward.level, reward.track)}>{theme.claimLabel}</Button>
          : <span className="reward-action locked-action">{lockedDescription}</span>}
    </article>
  )
}

function RewardTimeline({ pass, busy, onClaim }: {
  pass: PassState
  busy: boolean
  onClaim: (level: number, track: 'free' | 'elite') => void
}) {
  const { season } = pass
  const { theme } = season
  const levels = pass.rewards
  const sectionTheme = {
    '--pass-bg': theme.background,
    '--pass-surface': theme.surface,
    '--pass-accent': theme.accent,
    '--pass-secondary': theme.secondary,
    '--pass-text': theme.text,
    '--pass-free': theme.free,
    '--pass-elite': theme.elite,
  } as CSSProperties

  return (
    <section className="progress-section" style={sectionTheme} aria-label={`${season.name} rewards`}>
      <div className="track-heading">
        <div>
          <span className="heading-mark" aria-hidden="true">♛</span>
          <div>
            <h2>{season.name} · Rewards</h2>
            <p>Unclaimed rewards stay available after the season ends.</p>
          </div>
        </div>
        <span className="track-count">LEVEL <strong>{pass.level}</strong><i> / {season.levelCount}</i></span>
      </div>
      <div className="reward-scroller" tabIndex={0} aria-label="Scroll through the reward levels">
        <div className="track-inner">
          <div className="track-lane" aria-label="Free rewards">
            <div className="lane-label free-label"><span aria-hidden="true">♙</span>{theme.freeLabel}</div>
            {levels.map((level) => <RewardCard
              key={`free-${level.level}`} reward={level.free} season={season} eliteUnlocked={pass.eliteUnlocked}
              finalReward={level.level === season.levelCount}
              busy={busy} onClaim={onClaim}
            />)}
          </div>
          <div className="elite-rail" aria-hidden="true" />
          <div className="track-lane" aria-label="Elite rewards">
            <div className="lane-label elite-label"><span aria-hidden="true">♛</span>{theme.eliteLabel}</div>
            {levels.map((level) => <RewardCard
              key={`elite-${level.level}`} reward={level.elite} season={season} eliteUnlocked={pass.eliteUnlocked}
              finalReward={level.level === season.levelCount}
              busy={busy} onClaim={onClaim}
            />)}
          </div>
          <div className="track-legend" aria-hidden="true">
            <span><i className="legend-dot claimed-dot" />Claimed</span>
            <span><i className="legend-dot available-dot" />Available</span>
            <span><i className="legend-dot locked-dot" />Locked</span>
            <span className="swipe-hint">SCROLL TO EXPLORE ALL {season.levelCount} LEVELS →</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export function NotPawnPassPage() {
  const { wallet, setWallet } = useEconomy()
  const [data, setData] = useState<PassData>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmPurchase, setConfirmPurchase] = useState(false)
  const [claimedMessage, setClaimedMessage] = useState('')
  const load = useCallback(async () => {
    try { setData(await loadNotPawnPass()); setError('') } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { void load() }, [load])

  const run = async (job: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setError('')
    try { await job() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const buyElite = () => {
    const pass = data?.current
    if (!pass) return
    void run(async () => {
      const result = await buyNotPawnElite(pass.season.id)
      setWallet(result.wallet)
      setConfirmPurchase(false)
      await load()
    })
  }
  const claimOne = (seasonId: string, level: number, track: 'free' | 'elite') => {
    void run(async () => {
      const result = await claimNotPawnReward(seasonId, level, track)
      setWallet(result.wallet)
      setClaimedMessage(`${result.reward.name} claimed`)
      await load()
      window.setTimeout(() => setClaimedMessage(''), 2500)
    })
  }
  const claimAll = (seasonId: string) => {
    void run(async () => {
      const result = await claimAllNotPawnRewards(seasonId)
      setWallet(result.wallet)
      setClaimedMessage(result.rewards.length
        ? `${result.rewards.length} reward${result.rewards.length === 1 ? '' : 's'} claimed`
        : 'No rewards are ready to claim')
      await load()
      window.setTimeout(() => setClaimedMessage(''), 2500)
    })
  }

  if (!data) return <div className="notpawn-shell notpawn-message" role={error ? 'alert' : 'status'}>{error || 'Loading NotPawn Pass…'}</div>
  const pass = data.current
  const season = pass?.season
  const theme = season?.theme
  const finalEliteReward = pass?.rewards.find((level) => level.level === season?.levelCount)?.elite
  const kingTitle = finalEliteReward?.name ?? 'Golden King'
  const kingImage = finalEliteReward?.artworkUrl || GOLDEN_KING_ART
  const themeStyles = theme ? {
    '--pass-bg': theme.background,
    '--pass-surface': theme.surface,
    '--pass-accent': theme.accent,
    '--pass-secondary': theme.secondary,
    '--pass-text': theme.text,
    '--pass-free': theme.free,
    '--pass-elite': theme.elite,
  } as CSSProperties : undefined
  const daysLeft = season ? Math.max(0, Math.ceil((new Date(season.endsAt).getTime() - Date.now()) / 86_400_000)) : 0
  const overall = pass ? Math.min(100, Math.round((pass.xpTotal / Math.max(1, pass.requiredXp)) * 100)) : 0
  const xpLeft = pass ? Math.max(0, pass.xpForNext - pass.xpIntoLevel) : 0
  const canAfford = wallet != null && wallet.gems >= (season?.elitePrice ?? 0)
  const claimable = pass?.rewards.some((level) =>
    [level.free, level.elite].some((reward) => reward?.available && !reward.claimed))

  return (
    <div className="notpawn-shell" style={themeStyles}>
      <div className="castle-glow" aria-hidden="true" />
      {error && <p role="alert" className="notpawn-alert">{error}</p>}
      {claimedMessage && <p role="status" className="notpawn-toast">{claimedMessage}</p>}

      <header className="pass-hero">
        {season?.bannerUrl && <img className="hero-banner" src={season.bannerUrl} alt="" />}
        <div className="hero-copy">
          <p className="season-kicker">{theme?.headerLabel ?? 'NotChess seasonal rewards'}</p>
          <h1>{season?.passTitle ?? 'NotPawn Pass'}</h1>
          {season ? <>
            <div className="season-ribbon"><i aria-hidden="true" />{theme?.eliteLabel ?? 'ELITE'} <span>{season.name}</span><i aria-hidden="true" /></div>
            <p className="hero-tagline">{season.tagline}</p>
            <p className="season-timer"><span aria-hidden="true">⌛</span>{daysLeft} day{daysLeft === 1 ? '' : 's'} remaining</p>
          </> : <p className="hero-tagline">No season is currently active. Previous season rewards remain below.</p>}
        </div>

        {pass && season && <div className="player-progress">
          <div className="level-shield"><small>LEVEL</small><strong>{pass.level}</strong></div>
          <div className="xp-wrap">
            <div className="xp-label"><strong>{pass.xpTotal.toLocaleString()} XP</strong><span>{pass.level >= season.levelCount ? 'SEASON COMPLETE' : `${xpLeft} XP TO NEXT LEVEL`}</span></div>
            <div className="xp-track" role="progressbar" aria-label="Full season progression" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall}>
              <i style={{ width: `${overall}%` }} />
            </div>
            <div className="xp-total">{overall}% · {pass.xpTotal.toLocaleString()} / {pass.requiredXp.toLocaleString()} XP</div>
          </div>
        </div>}

        <div className="pass-medallion" aria-label={`${theme?.eliteLabel ?? 'Elite'} pass`}>
          <span>{theme?.emblem ?? '♟'}</span><b>{theme?.eliteLabel ?? 'ELITE'}</b><small>NOTCHESS PASS</small>
        </div>
        <aside className="king-showcase" aria-label="Golden King, level 30 ultimate reward">
          <div className="showcase-aura" aria-hidden="true" />
          <img className="king-art-image" src={kingImage} alt={`${kingTitle}, the ultimate Elite Pass reward`} />
          {season && <div className="king-caption">
            <small>LEVEL {season.levelCount} · {theme?.finalLabel ?? 'Final Reward'}</small>
            <strong>{kingTitle}</strong>
            <span>ULTIMATE {theme?.eliteLabel.toUpperCase() ?? 'ELITE'} REWARD</span>
          </div>}
        </aside>
      </header>

      {pass && season && <section className="pass-actions" aria-label="Pass actions">
        <div className="elite-summary">
          <span className="purchase-crest" aria-hidden="true">♛</span>
          <div>
            <h2>{season.theme.eliteLabel} Pass</h2>
            <p>Unlock an extra reward at every reached level, including levels already passed. One purchase for this season; no competitive advantages.</p>
          </div>
          {pass.eliteUnlocked
            ? <span className="elite-owned">✓ {season.theme.eliteLabel} UNLOCKED</span>
            : <span className="elite-price"><CurrencyIcon currency="gems" />{season.elitePrice}<small>GEMS</small></span>}
        </div>
        {!pass.eliteUnlocked && <Button variant="gold" className="buy-button" disabled={busy || wallet == null}
          onClick={() => setConfirmPurchase(true)}>
          {wallet != null && !canAfford ? 'GET MORE GEMS' : `UNLOCK ${season.theme.eliteLabel.toUpperCase()} REWARDS`}
        </Button>}
      </section>}

      {pass && <div className="pass-toolbar">
        <p>Daily and weekly missions are the main way to earn Pass XP. <Link to="/missions">View missions</Link></p>
        <Button variant="gold" disabled={busy || !claimable} onClick={() => claimAll(pass.season.id)}>
          {theme?.claimAllLabel ?? 'Claim All Available'}
        </Button>
      </div>}

      {pass && <RewardTimeline pass={pass} busy={busy} onClaim={(level, track) => claimOne(pass.season.id, level, track)} />}
      {data.previous.map((old) => (
        <RewardTimeline key={old.season.id} pass={old} busy={busy} onClaim={(level, track) => claimOne(old.season.id, level, track)} />
      ))}
      {!pass && !data.previous.length && <p className="notpawn-empty">No season rewards are available yet.</p>}

      {confirmPurchase && pass && season && (
        <Dialog title={`Unlock the ${season.theme.eliteLabel} Pass?`} onCancel={() => setConfirmPurchase(false)}>
          <div className="notpawn-confirm">
            <p>Spend exactly <strong><CurrencyIcon currency="gems" /> {season.elitePrice} Gems</strong> to unlock all {season.theme.eliteLabel} rewards in {season.name}, including rewards for levels you already reached.</p>
            <p>This is a one-time purchase for this season and does not renew. Pass rewards do not provide stronger chess pieces.</p>
            {!canAfford && <p className="notpawn-insufficient">Not enough Gems. <Link to="/shop">Visit the shop</Link>.</p>}
            <Button variant="gold" disabled={busy || !canAfford} onClick={buyElite}>Confirm · {season.elitePrice} Gems</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

export type NotPawnPassLevel = PassLevel
