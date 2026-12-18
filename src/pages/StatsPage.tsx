import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { RankBadge } from '../components/competitive/RankBadge'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n } from '../i18n'
import { claimSeason, loadCompetitive, loadHistory, loadSeasons, type Competitive, type HistoryRow, type SeasonResult } from '../services/competitive'

const sign = (n: number) => (n > 0 ? `+${n}` : String(n))

export function StatsPage() {
  const { setWallet } = useEconomy()
  const { t, tx, n, date } = useI18n()
  const [c, setC] = useState<Competitive>()
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [page, setPage] = useState(0)
  const [seasons, setSeasons] = useState<SeasonResult[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { loadCompetitive().then(setC, (e: Error) => setError(e.message)); loadSeasons().then(setSeasons, () => undefined) }, [])
  useEffect(() => { loadHistory(page * 10).then(setHistory, (e: Error) => setError(e.message)) }, [page])
  const claim = async (id: number) => {
    if (busy) return
    setBusy(true); setError('')
    try { setWallet(await claimSeason(id)); setSeasons(await loadSeasons()) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  if (!c) return error ? <p role="alert">{tx(error)}</p> : <p role="status">{t('common.loading')}</p>
  const { stats } = c
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-gold">{t('stats.title')}</h1>
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><p className="mb-1 text-sm">{t('stats.seasonRank', { season: tx(c.season.name), rating: n(c.seasonRating) })}</p><RankBadge rank={c.rank} rating={c.seasonRating} /></div>
        <dl className="grid grid-cols-2 gap-2 rounded-lg border border-purple-dark bg-surface p-3">
          <dt>{t('stats.rating')}</dt><dd className="font-mono text-gold">{c.rating}</dd>
          <dt>{t('stats.highest')}</dt><dd className="font-mono">{c.peak}</dd>
          <dt>{t('stats.rankedMatches')}</dt><dd className="font-mono">{stats.total}</dd>
          <dt>{t('stats.wld')}</dt><dd dir="ltr" className="font-mono text-start">{stats.wins} / {stats.losses} / {stats.draws}</dd>
          <dt>{t('stats.winRate')}</dt><dd dir="ltr" className="font-mono text-start">{stats.total ? Math.round((stats.wins / stats.total) * 100) : 0}%</dd>
        </dl>
      </div>
      <section aria-label={t('stats.recent')} className="space-y-1">
        <h2 className="font-display text-2xl">{t('stats.recent')}</h2>
        {c.recent.length ? <p>{c.recent.map((r, i) => <span key={i} className={`me-1 inline-block w-6 rounded text-center ${r === 'win' ? 'bg-gold text-bg' : r === 'loss' ? 'bg-red-800' : 'bg-purple-dark'}`} aria-label={t(`result.${r}`)}>{t(`mark.${r}`)}</span>)} <span className="ms-2">{t('stats.delta', { delta: sign(c.recentDelta), count: c.recent.length })}</span></p> : <p>{t('stats.noRanked')}</p>}
      </section>
      <section aria-label={t('stats.history')} className="space-y-2">
        <h2 className="font-display text-2xl">{t('stats.history')}</h2>
        <ul className="space-y-1">
          {history.map((h) => (
            <li key={h.matchId} className="flex flex-wrap gap-x-3 rounded border border-purple-dark bg-surface p-2">
              <strong className={h.result === 'win' ? 'text-gold' : ''}>{t(`result.${h.result}`)}</strong>
              <span>{t('stats.vs', { name: h.opponent, rating: h.opponentRating })}</span><span dir="ltr" className="font-mono">{sign(h.delta)} → {h.rating}</span>
              <span className="text-sm text-slate-300">{h.tc} · {tx(h.reason)} · {date(h.at)}</span>
            </li>
          ))}
          {!history.length && <li>{t('stats.noMatches')}</li>}
        </ul>
        <div className="flex gap-2"><Button disabled={page === 0} onClick={() => setPage(page - 1)}>{t('stats.newer')}</Button><Button disabled={history.length < 10} onClick={() => setPage(page + 1)}>{t('stats.older')}</Button></div>
      </section>
      <section aria-label={t('stats.past')} className="space-y-2">
        <h2 className="font-display text-2xl">{t('stats.past')}</h2>
        <ul className="space-y-1">
          {seasons.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded border border-purple-dark bg-surface p-2">
              <strong>{tx(s.name)}</strong><span>{t('stats.finished', { rank: s.rank ?? '–', rating: s.rating, games: s.games })}</span>
              {s.claimed ? <span className="text-gold">{t('stats.claimed')}</span> : s.claimable ? <Button disabled={busy} onClick={() => claim(s.id)}>{t('stats.claim')}</Button> : <span className="text-sm">{t('stats.needFive')}</span>}
            </li>
          ))}
          {!seasons.length && <li>{t('stats.noSeasons')}</li>}
        </ul>
      </section>
    </div>
  )
}
