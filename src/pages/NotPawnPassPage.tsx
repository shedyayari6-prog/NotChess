import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { CurrencyIcon } from '../components/economy/CurrencyIcon'
import { Dialog } from '../components/Dialog'
import { useEconomy } from '../hooks/useEconomy'
import { Rich, useI18n, type I18n } from '../i18n'
import {
  buyNotPawnElite, claimAllNotPawnRewards, claimNotPawnReward, loadNotPawnPass,
  type PassData, type PassLevel, type PassReward, type PassState,
} from '../services/notpawnPass'
import '../styles/NotPawnPass.css'

const GOLDEN_KING_ART = '/assets/NotChess%20Elite%20Pass_%20Golden%20King.png'

const rewardLabel = (reward: PassReward, { t, tx, n }: I18n) => {
  if (reward.type === 'collectible' || reward.type === 'cosmetic') return tx(reward.name)
  return `${n(reward.amount ?? 0)} ${t(`currency.${reward.type}`)}`
}

function RewardCard({ reward, season, eliteUnlocked, finalReward, busy, onClaim }: {
  reward: PassReward | null
  season: PassState['season']
  eliteUnlocked: boolean
  finalReward: boolean
  busy: boolean
  onClaim: (level: number, track: 'free' | 'elite') => void
}) {
  const i18n = useI18n()
  const { t, tx } = i18n
  if (!reward) return <div className="reward-card reward-card-empty" aria-label={t('pass.noReward')}>—</div>

  const theme = season.theme
  const lockedElite = reward.track === 'elite' && !eliteUnlocked
  const seasonExpired = Date.now() > new Date(season.endsAt).getTime()
  const status = tx(reward.claimed ? theme.claimedLabel
    : reward.available ? theme.availableLabel : theme.lockedLabel)
  const lockedDescription = lockedElite
    ? tx(seasonExpired ? theme.expiredEliteText : theme.lockedEliteText).replaceAll('{elite}', tx(theme.eliteLabel))
    : tx(theme.lockedLevelText).replaceAll('{level}', String(reward.level))
  const art = reward.artworkUrl
    ? <img className="reward-art-image" src={reward.artworkUrl} alt="" loading="lazy" />
    : reward.type === 'collectible' || reward.type === 'cosmetic'
      ? <span className="reward-art reward-art-collectible" aria-hidden="true">♟</span>
      : <CurrencyIcon currency={reward.type} className="reward-art reward-currency-icon" />

  return (
    <article
      className={`reward-card ${reward.track === 'elite' ? 'elite-card' : 'free-card'} ${reward.claimed ? 'claimed' : ''} ${reward.available ? 'available' : 'locked'} ${finalReward ? 'final-card' : ''}`}
      aria-label={t('pass.cardAria', { level: reward.level, track: tx(theme[reward.track === 'elite' ? 'eliteLabel' : 'freeLabel']), name: tx(reward.name), status })}
    >
      <span className="reward-level">{t('pass.level', { level: reward.level })}</span>
      <span className="reward-status" aria-hidden="true">
        {reward.claimed ? '✓' : reward.available ? '!' : '🔒'}
      </span>
      <span className="reward-art-wrap">{art}</span>
      <strong className="reward-value" title={rewardLabel(reward, i18n)}>{rewardLabel(reward, i18n)}</strong>
      <span className="reward-description" title={tx(reward.description)}>{tx(reward.description)}</span>
      {reward.claimed
        ? <span className="reward-action claimed-action">{tx(theme.claimedLabel)}</span>
        : reward.available
          ? <Button className="reward-action" disabled={busy} onClick={() => onClaim(reward.level, reward.track)}>{tx(theme.claimLabel)}</Button>
          : <span className="reward-action locked-action">{lockedDescription}</span>}
    </article>
  )
}

function RewardTimeline({ pass, busy, onClaim }: {
  pass: PassState
  busy: boolean
  onClaim: (level: number, track: 'free' | 'elite') => void
}) {
  const { t, tx } = useI18n()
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
    <section className="progress-section" style={sectionTheme} aria-label={t('pass.rewardsAria', { season: tx(season.name) })}>
      <div className="track-heading">
        <div>
          <span className="heading-mark" aria-hidden="true">♛</span>
          <div>
            <h2>{t('pass.rewardsTitle', { season: tx(season.name) })}</h2>
            <p>{t('pass.unclaimedStay')}</p>
          </div>
        </div>
        <span className="track-count">{t('pass.levelWord')} <strong>{pass.level}</strong><i> / {season.levelCount}</i></span>
      </div>
      <div className="reward-scroller" tabIndex={0} aria-label={t('pass.scroll')}>
        <div className="track-inner">
          <div className="track-lane" aria-label={t('pass.freeRewards')}>
            <div className="lane-label free-label"><span aria-hidden="true">♙</span>{tx(theme.freeLabel)}</div>
            {levels.map((level) => <RewardCard
              key={`free-${level.level}`} reward={level.free} season={season} eliteUnlocked={pass.eliteUnlocked}
              finalReward={level.level === season.levelCount}
              busy={busy} onClaim={onClaim}
            />)}
          </div>
          <div className="elite-rail" aria-hidden="true" />
          <div className="track-lane" aria-label={t('pass.eliteRewards')}>
            <div className="lane-label elite-label"><span aria-hidden="true">♛</span>{tx(theme.eliteLabel)}</div>
            {levels.map((level) => <RewardCard
              key={`elite-${level.level}`} reward={level.elite} season={season} eliteUnlocked={pass.eliteUnlocked}
              finalReward={level.level === season.levelCount}
              busy={busy} onClaim={onClaim}
            />)}
          </div>
          <div className="track-legend" aria-hidden="true">
            <span><i className="legend-dot claimed-dot" />{t('common.claimed')}</span>
            <span><i className="legend-dot available-dot" />{t('pass.available')}</span>
            <span><i className="legend-dot locked-dot" />{t('pass.locked')}</span>
            <span className="swipe-hint">{t('pass.swipe', { n: season.levelCount })} →</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export function NotPawnPassPage() {
  const { wallet, setWallet } = useEconomy()
  const { t, tx, n } = useI18n()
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
      setClaimedMessage(t('pass.claimedOne', { name: tx(result.reward.name) }))
      await load()
      window.setTimeout(() => setClaimedMessage(''), 2500)
    })
  }
  const claimAll = (seasonId: string) => {
    void run(async () => {
      const result = await claimAllNotPawnRewards(seasonId)
      setWallet(result.wallet)
      setClaimedMessage(result.rewards.length
        ? t('pass.claimedMany', { count: result.rewards.length })
        : t('pass.noneReady'))
      await load()
      window.setTimeout(() => setClaimedMessage(''), 2500)
    })
  }

  if (!data) return <div className="notpawn-shell notpawn-message" role={error ? 'alert' : 'status'}>{error ? tx(error) : t('pass.loading')}</div>
  const pass = data.current
  const season = pass?.season
  const theme = season?.theme
  const finalEliteReward = pass?.rewards.find((level) => level.level === season?.levelCount)?.elite
  const kingTitle = tx(finalEliteReward?.name ?? 'Golden King')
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
      {error && <p role="alert" className="notpawn-alert">{tx(error)}</p>}
      {claimedMessage && <p role="status" className="notpawn-toast">{claimedMessage}</p>}

      <header className="pass-hero">
        {season?.bannerUrl && <img className="hero-banner" src={season.bannerUrl} alt="" />}
        <div className="hero-copy">
          <p className="season-kicker">{tx(theme?.headerLabel ?? 'NotChess seasonal rewards')}</p>
          <h1>{tx(season?.passTitle ?? 'NotPawn Pass')}</h1>
          {season ? <>
            <div className="season-ribbon"><i aria-hidden="true" />{tx(theme?.eliteLabel ?? 'Elite').toUpperCase()} <span>{tx(season.name)}</span><i aria-hidden="true" /></div>
            <p className="hero-tagline">{tx(season.tagline)}</p>
            <p className="season-timer"><span aria-hidden="true">⌛</span>{t('pass.daysLeft', { count: daysLeft })}</p>
          </> : <p className="hero-tagline">{t('pass.noSeason')}</p>}
        </div>

        {pass && season && <div className="player-progress">
          <div className="level-shield"><small>{t('pass.levelWord')}</small><strong>{pass.level}</strong></div>
          <div className="xp-wrap">
            <div className="xp-label"><strong>{n(pass.xpTotal)} XP</strong><span>{pass.level >= season.levelCount ? t('pass.complete') : t('pass.toNext', { xp: n(xpLeft) })}</span></div>
            <div className="xp-track" role="progressbar" aria-label={t('pass.progression')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall}>
              <i style={{ width: `${overall}%` }} />
            </div>
            <div className="xp-total"><bdi dir="ltr">{overall}% · {n(pass.xpTotal)} / {n(pass.requiredXp)} XP</bdi></div>
          </div>
        </div>}

        <div className="pass-medallion" aria-label={t('pass.medallionAria', { elite: tx(theme?.eliteLabel ?? 'Elite') })}>
          <span>{theme?.emblem ?? '♟'}</span><b>{tx(theme?.eliteLabel ?? 'Elite').toUpperCase()}</b><small>{t('pass.brand')}</small>
        </div>
        <aside className="king-showcase" aria-label={t('pass.kingAria', { level: season?.levelCount ?? 30 })}>
          <div className="showcase-aura" aria-hidden="true" />
          <img className="king-art-image" src={kingImage} alt={t('pass.kingAlt', { name: kingTitle })} />
          {season && <div className="king-caption">
            <small>{t('pass.level', { level: season.levelCount })} · {tx(theme?.finalLabel ?? 'Final Reward')}</small>
            <strong>{kingTitle}</strong>
            <span>{t('pass.ultimate', { elite: tx(theme?.eliteLabel ?? 'Elite').toUpperCase() })}</span>
          </div>}
        </aside>
      </header>

      {pass && season && <section className="pass-actions" aria-label={t('pass.actions')}>
        <div className="elite-summary">
          <span className="purchase-crest" aria-hidden="true">♛</span>
          <div>
            <h2>{t('pass.eliteTitle', { elite: tx(season.theme.eliteLabel) })}</h2>
            <p>{t('pass.eliteText')}</p>
          </div>
          {pass.eliteUnlocked
            ? <span className="elite-owned">{t('pass.unlocked', { elite: tx(season.theme.eliteLabel).toUpperCase() })}</span>
            : <span className="elite-price"><CurrencyIcon currency="gems" />{n(season.elitePrice)}<small>{t('currency.gems').toUpperCase()}</small></span>}
        </div>
        {!pass.eliteUnlocked && <Button variant="gold" className="buy-button" disabled={busy || wallet == null}
          onClick={() => setConfirmPurchase(true)}>
          {wallet != null && !canAfford ? t('pass.moreGems') : t('pass.unlock', { elite: tx(season.theme.eliteLabel).toUpperCase() })}
        </Button>}
      </section>}

      {pass && <div className="pass-toolbar">
        <p>{t('pass.missionsHint')} <Link to="/missions">{t('pass.viewMissions')}</Link></p>
        <Button variant="gold" disabled={busy || !claimable} onClick={() => claimAll(pass.season.id)}>
          {tx(theme?.claimAllLabel ?? 'Claim All Available')}
        </Button>
      </div>}

      {pass && <RewardTimeline pass={pass} busy={busy} onClaim={(level, track) => claimOne(pass.season.id, level, track)} />}
      {data.previous.map((old) => (
        <RewardTimeline key={old.season.id} pass={old} busy={busy} onClaim={(level, track) => claimOne(old.season.id, level, track)} />
      ))}
      {!pass && !data.previous.length && <p className="notpawn-empty">{t('pass.noRewards')}</p>}

      {confirmPurchase && pass && season && (
        <Dialog title={t('pass.confirmTitle', { elite: tx(season.theme.eliteLabel) })} onCancel={() => setConfirmPurchase(false)}>
          <div className="notpawn-confirm">
            <p><Rich text={t('pass.spend', { elite: tx(season.theme.eliteLabel), season: tx(season.name) })}
              parts={{ price: <strong><CurrencyIcon currency="gems" /> {n(season.elitePrice)} {t('currency.gems')}</strong> }} /></p>
            <p>{t('pass.oneTime')}</p>
            {!canAfford && <p className="notpawn-insufficient">{t('pass.notEnoughGems')} <Link to="/shop">{t('pass.visitShop')}</Link>.</p>}
            <Button variant="gold" disabled={busy || !canAfford} onClick={buyElite}>{t('pass.confirmButton', { price: n(season.elitePrice) })}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

export type NotPawnPassLevel = PassLevel
