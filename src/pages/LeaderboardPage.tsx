import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { loadBoard, loadPosition, loadSeasonTiers, type BoardRow, type Position } from '../services/competitive'

const PAGE = 20
export function LeaderboardPage() {
  const me = useAuth().session!.user.id
  const { t, tx, n, rank } = useI18n()
  const [scope, setScope] = useState<'global' | 'season'>('global')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<BoardRow[]>()
  const [mine, setMine] = useState<Position | null>()
  const [tiers, setTiers] = useState<Awaited<ReturnType<typeof loadSeasonTiers>>>([])
  const [error, setError] = useState('')
  useEffect(() => {
    setRows(undefined); setError('')
    loadBoard(scope, page * PAGE, PAGE).then(setRows, (e: Error) => setError(e.message))
  }, [scope, page])
  useEffect(() => { loadPosition(scope).then(setMine, () => setMine(null)) }, [scope])
  useEffect(() => { loadSeasonTiers().then(setTiers, () => undefined) }, [])
  const pick = (s: 'global' | 'season') => { setScope(s); setPage(0) }
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">{t('board.title')}</h1>
      <div className="flex gap-2" role="group" aria-label={t('board.title')}>
        <Button aria-pressed={scope === 'global'} onClick={() => pick('global')}>{t('board.global')}</Button>
        <Button aria-pressed={scope === 'season'} onClick={() => pick('season')}>{t('board.season')}</Button>
      </div>
      {mine ? <p role="status">{t('board.position')} <strong dir="ltr" className="text-gold">#{mine.pos}</strong> {t('board.of', { total: mine.total })} · {t('board.rating', { n: mine.rating })} · {t('board.wins', { n: mine.wins })}</p>
        : mine === null && <p role="status">{t('board.playRanked')}</p>}
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      {!rows && !error && <p role="status">{t('common.loading')}</p>}
      {rows && (
        <table className="w-full text-start">
          <caption className="sr-only">{scope === 'global' ? t('board.captionGlobal') : t('board.captionSeason')}</caption>
          <thead><tr className="text-gold"><th scope="col" className="text-start">#</th><th scope="col" className="text-start">{t('board.player')}</th><th scope="col" className="text-start">{t('board.rank')}</th><th scope="col" className="text-end">{t('stats.rating')}</th><th scope="col" className="text-end">{t('board.winsCol')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player_id} className={`border-t border-purple-dark ${r.player_id === me ? 'bg-purple-dark/40 font-bold' : ''}`}>
                <td>{r.pos}</td><td>{r.display_name} <bdi dir="ltr" className="text-sm text-slate-300">@{r.username}</bdi></td>
                <td>{rank({ tier: r.tier, division: r.division })}</td><td className="text-end font-mono">{r.rating}</td><td className="text-end font-mono">{r.wins}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>{t('board.noPlayers')}</td></tr>}
          </tbody>
        </table>
      )}
      <div className="flex items-center gap-2">
        <Button disabled={page === 0} onClick={() => setPage(page - 1)}>{t('common.previous')}</Button>
        <span>{t('board.page', { n: page + 1 })}</span>
        <Button disabled={!rows || rows.length < PAGE} onClick={() => setPage(page + 1)}>{t('common.next')}</Button>
      </div>
      {scope === 'season' && (
        <section aria-label={t('board.rewards')} className="space-y-1">
          <h2 className="font-display text-2xl">{t('board.rewards')}</h2>
          <p className="text-sm">{t('board.rewardsText1')} <Link to="/stats" className="text-gold underline">{t('board.statsPage')}</Link>.</p>
          <ul className="text-sm">{tiers.map((tier) => (
            <li key={tier.min_rank}><bdi dir="ltr">{tier.max_rank > 100000 ? `#${tier.min_rank}+` : tier.min_rank === tier.max_rank ? `#${tier.min_rank}` : `#${tier.min_rank}–${tier.max_rank}`}</bdi>: {[
              `${n(tier.gold)} ${t('currency.gold')}`, `${n(tier.gems)} ${t('currency.gems')}`,
              tier.fragments ? `${n(tier.fragments)} ${t('currency.fragments')}` : '',
              tier.piece_id ? t('board.piece', { name: tx(tier.piece_id.charAt(0).toUpperCase() + tier.piece_id.slice(1)) }) : '',
              tier.cosmetic_id ? t('board.skin', { name: tx(tier.cosmetic_id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')) }) : '',
            ].filter(Boolean).join(t('sep'))}</li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}
