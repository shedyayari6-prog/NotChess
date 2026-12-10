import { rankName, rankProgress, type RankInfo } from '../../services/competitive'

const TIER_COLOR: Record<string, string> = {
  Bronze: 'border-orange-700 text-orange-300', Silver: 'border-slate-300 text-slate-200', Gold: 'border-gold text-gold',
  Platinum: 'border-cyan-300 text-cyan-200', Diamond: 'border-sky-400 text-sky-300', Master: 'border-purple text-purple-300',
}
export function RankBadge({ rank, rating }: { rank: RankInfo; rating: number }) {
  const p = rankProgress(rating, rank)
  return (
    <div className={`space-y-1 rounded-lg border-2 bg-surface p-3 ${TIER_COLOR[rank.tier] ?? ''}`}>
      <p className="font-display text-2xl">{rankName(rank)}</p>
      <div className="h-2 overflow-hidden rounded bg-bg" role="progressbar" aria-label="Progress to next rank" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
        <div className="h-full bg-gold" style={{ width: `${p * 100}%` }} />
      </div>
      <p className="text-sm text-slate-200">{rank.next == null ? 'Top rank reached' : `${rank.next - rating} to ${rank.nextName}`}</p>
    </div>
  )
}
