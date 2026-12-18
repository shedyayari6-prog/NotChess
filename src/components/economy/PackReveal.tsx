import { useEffect, useRef, useState } from 'react'
import { Button } from '../Button'
import { Art } from './PieceArt'
import { CATALOG } from '../../data/catalog'
import { useSettings } from '../../hooks/useSettings'
import { useI18n } from '../../i18n'
import { play, type Sound } from '../../lib/sound'
import type { PackReward } from '../../services/economy'
import { RARITY_COLOR } from '../../utils/economy'

type Phase = 'preparing' | 'charging' | 'burst' | 'revealing' | 'ready' | 'collected'
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical']

function revealSound(rarity: string): Sound {
  const key = rarity.toLowerCase()
  return key === 'uncommon' ? 'packRevealUncommon'
    : key === 'rare' ? 'packRevealRare'
      : key === 'epic' ? 'packRevealEpic'
        : key === 'legendary' ? 'packRevealLegendary'
          : key === 'mythical' ? 'packRevealMythical' : 'packRevealCommon'
}

/** Rewards are displayed only after the economy RPC has stored and returned them. */
export function PackReveal({ rewards, replayed, packArtwork, onClose }: { rewards: PackReward[]; replayed: boolean; packArtwork?: string; onClose: () => void }) {
  const settings = useSettings()
  const { t, tx, rarity: rarityName } = useI18n()
  const [phase, setPhase] = useState<Phase>(() => settings.motion === 'full' ? 'preparing' : 'ready')
  const [revealed, setRevealed] = useState(() => settings.motion === 'full' ? 0 : rewards.length)
  const soundedStages = useRef(new Set<Phase>())
  const highestRarity = rewards.reduce((highest, reward) => {
    const rarity = reward.rarity.toLowerCase()
    return RARITIES.indexOf(rarity) > RARITIES.indexOf(highest) ? rarity : highest
  }, 'common')
  const canClose = phase === 'collected' || (replayed && phase === 'ready')
  const cinematic = phase === 'preparing' || phase === 'charging' || phase === 'burst'

  useEffect(() => {
    if (settings.motion !== 'full') {
      setPhase('ready')
      setRevealed(rewards.length)
      return
    }

    let timer: number | undefined
    if (phase === 'preparing') {
      if (!soundedStages.current.has(phase)) { soundedStages.current.add(phase); play('packOpen') }
      timer = window.setTimeout(() => setPhase('charging'), 700)
    } else if (phase === 'charging') {
      if (!soundedStages.current.has(phase)) { soundedStages.current.add(phase); play('packCharge') }
      timer = window.setTimeout(() => setPhase('burst'), 1_150)
    } else if (phase === 'burst') {
      if (!soundedStages.current.has(phase)) { soundedStages.current.add(phase); play('packBurst') }
      timer = window.setTimeout(() => setPhase('revealing'), 650)
    } else if (phase === 'revealing') {
      if (revealed >= rewards.length) {
        setPhase('ready')
      } else {
        timer = window.setTimeout(() => {
          setRevealed((count) => count + 1)
          play(revealSound(rewards[revealed].rarity))
        }, 620)
      }
    }
    return () => { if (timer !== undefined) window.clearTimeout(timer) }
  }, [phase, revealed, rewards, settings.motion])

  const skip = () => {
    setRevealed(rewards.length)
    setPhase('ready')
  }
  const finish = () => {
    if (phase === 'ready' && !replayed) {
      play('packCollect')
      setPhase('collected')
    } else if (canClose) onClose()
  }
  const title = phase === 'preparing' ? t('pack.preparing')
    : phase === 'charging' ? t('pack.charging')
      : phase === 'burst' ? t('pack.burst')
        : phase === 'revealing' ? t('pack.revealing')
          : phase === 'collected' ? t('pack.collected')
            : t('pack.ready')

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('pack.dialog')}
      tabIndex={-1}
      className={`pack-overlay pack-rarity-${highestRarity}`}
      onKeyDown={(e) => { if (e.key === 'Escape' && canClose) onClose() }}
    >
      <div className="pack-dialog">
        <h2 className="font-display text-3xl text-gold" aria-live="polite">{title}</h2>
        <p className="sr-only" role="status">{phase === 'collected' ? t('pack.addedSr') : ''}</p>
        {replayed && <p role="status">{t('pack.replayed')}</p>}

        {cinematic && (
          <div className={`pack-cinematic pack-stage-${phase}`} aria-hidden="true">
            <span className="pack-energy-ring pack-energy-ring--one" />
            <span className="pack-energy-ring pack-energy-ring--two" />
            <div className="pack-cinematic-sigil">
              {packArtwork ? <img src={packArtwork} alt="" /> : 'N'}
            </div>
            <span className="pack-cinematic-spark pack-cinematic-spark--one">✦</span>
            <span className="pack-cinematic-spark pack-cinematic-spark--two">✧</span>
            <span className="pack-cinematic-spark pack-cinematic-spark--three">✦</span>
          </div>
        )}

        {!cinematic && (
          <ul className="pack-reward-grid">
            {rewards.map((reward, i) => {
              const piece = CATALOG.find((item) => item.id === reward.piece)
              const rarity = reward.rarity.toLowerCase()
              const isRevealed = i < revealed
              const isEntering = phase === 'revealing' && i === revealed - 1
              return (
                <li key={`${reward.piece}-${i}`} className={`pack-reward ${isRevealed ? `pack-reward--${rarity}` : 'pack-reward--back'} ${isEntering ? 'pack-reward--enter' : ''} ${phase === 'collected' ? 'pack-reward--collected' : ''}`}>
                  {isRevealed ? (
                    <div className={`pack-reward-card ${RARITY_COLOR[rarity] ?? ''}`}>
                      {piece ? <Art p={piece} /> : <div className="pack-reward-placeholder" aria-hidden="true">✦</div>}
                      <strong className="block">{tx(piece?.name ?? reward.piece.charAt(0).toUpperCase() + reward.piece.slice(1))}</strong>
                      <span className="block text-sm">{rarityName(reward.rarity)}</span>
                      {piece && <p className="mt-1 text-xs text-slate-200">{tx(piece.abilityText || piece.description)}</p>}
                      <span className={`mt-2 block text-sm ${reward.duplicate ? 'text-sky-300' : 'text-gold'}`}>
                        {reward.duplicate ? t('pack.duplicate', { n: reward.fragments ?? 0 }) : t('pack.new')}
                      </span>
                    </div>
                  ) : (
                    <div className="pack-card-back" aria-label={t('pack.cardBack', { n: i + 1 })}>
                      <span>N</span><small>NOTCHESS</small>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          {(cinematic || phase === 'revealing') && <Button autoFocus={phase === 'preparing'} playSound={false} onClick={skip}>{t('pack.skip')}</Button>}
          {phase === 'ready' && !replayed && <Button autoFocus playSound={false} variant="gold" onClick={finish}>{t('pack.collect')}</Button>}
          {canClose && <Button autoFocus playSound={false} onClick={finish}>{replayed ? t('common.close') : t('common.done')}</Button>}
        </div>
      </div>
    </div>
  )
}
