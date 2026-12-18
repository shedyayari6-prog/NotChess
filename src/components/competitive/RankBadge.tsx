import { useI18n } from '../../i18n'
import { rankProgress, type RankInfo } from '../../services/competitive'

const TIER_COLOR: Record<string, string> = {
  Bronze: 'border-orange-700 text-orange-300', Silver: 'border-slate-300 text-slate-200', Gold: 'border-gold text-gold',
  Platinum: 'border-cyan-300 text-cyan-200', Diamond: 'border-sky-400 text-sky-300', Master: 'border-purple text-purple-300',
}
const TIER_ICON: Record<string, number> = { Bronze: 0, Silver: 1, Gold: 2, Platinum: 3, Diamond: 4, Master: 4 }
const TIER_ART: Record<string, string> = {
  Bronze: 'bronze.png',
  Silver: 'silver.png',
  Gold: 'gold.png',
  Diamond: 'diamon.png',
  Master: 'hero.png',
}

function RankIcon({ tier }: { tier: string }) {
  const art = TIER_ART[tier]
  if (art) return <img aria-hidden="true" className="rank-icon shrink-0 object-contain" src={`/assets/ui/ranks/${art}`} alt="" />

  const index = TIER_ICON[tier] ?? 0
  return <span aria-hidden="true" className="rank-icon shrink-0" style={{
    backgroundImage: 'url(/assets/ui/ranks/ranks_icon_sheet.png)',
    backgroundPosition: `${index * 25}% 0%`,
  }} />
}

export function RankBadge({ rank, rating }: { rank: RankInfo; rating: number }) {
  const p = rankProgress(rating, rank)
  const { t, tx, rank: rankLabel } = useI18n()
  return (
    <div className={`space-y-1 rounded-lg border-2 bg-surface p-3 ${TIER_COLOR[rank.tier] ?? ''}`}>
      <p className="flex items-center gap-2 font-display text-2xl"><RankIcon tier={rank.tier} />{rankLabel(rank)}</p>
      <div className="h-2 overflow-hidden rounded bg-bg" role="progressbar" aria-label={t('rank.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
        <div className="h-full bg-gold" style={{ width: `${p * 100}%` }} />
      </div>
      <p className="text-sm text-slate-200">{rank.next == null ? t('rank.top') : t('rank.toNext', { points: rank.next - rating, name: tx(rank.nextName ?? '') })}</p>
    </div>
  )
}
