import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { RankBadge } from '../components/competitive/RankBadge'
import { useEconomy } from '../hooks/useEconomy'
import { claimSeason, loadCompetitive, loadHistory, loadSeasons, type Competitive, type HistoryRow, type SeasonResult } from '../services/competitive'

const MARK = { win: 'W', loss: 'L', draw: 'D' } as const
const sign = (n: number) => (n > 0 ? `+${n}` : String(n))

export function StatsPage() {
  const { setWallet } = useEconomy()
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
  if (!c) return error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>
  const { stats } = c
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-gold">Competitive stats</h1>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><p className="mb-1 text-sm">{c.season.name} rank (season rating {c.seasonRating})</p><RankBadge rank={c.rank} rating={c.seasonRating} /></div>
        <dl className="grid grid-cols-2 gap-2 rounded-lg border border-purple-dark bg-surface p-3">
          <dt>Rating</dt><dd className="font-mono text-gold">{c.rating}</dd>
          <dt>Highest</dt><dd className="font-mono">{c.peak}</dd>
          <dt>Ranked matches</dt><dd className="font-mono">{stats.total}</dd>
          <dt>Wins / losses / draws</dt><dd className="font-mono">{stats.wins} / {stats.losses} / {stats.draws}</dd>
          <dt>Win rate</dt><dd className="font-mono">{stats.total ? Math.round((stats.wins / stats.total) * 100) : 0}%</dd>
        </dl>
      </div>
      <section aria-label="Recent performance" className="space-y-1">
        <h2 className="font-display text-2xl">Recent performance</h2>
        {c.recent.length ? <p>{c.recent.map((r, i) => <span key={i} className={`mr-1 inline-block w-6 rounded text-center ${r === 'win' ? 'bg-gold text-bg' : r === 'loss' ? 'bg-red-800' : 'bg-purple-dark'}`} aria-label={r}>{MARK[r]}</span>)} <span className="ml-2">{sign(c.recentDelta)} rating over the last {c.recent.length}</span></p> : <p>No ranked matches yet.</p>}
      </section>
      <section aria-label="Match history" className="space-y-2">
        <h2 className="font-display text-2xl">Match history</h2>
        <ul className="space-y-1">
          {history.map((h) => (
            <li key={h.matchId} className="flex flex-wrap gap-x-3 rounded border border-purple-dark bg-surface p-2">
              <strong className={h.result === 'win' ? 'text-gold' : ''}>{h.result.toUpperCase()}</strong>
              <span>vs {h.opponent} ({h.opponentRating})</span><span className="font-mono">{sign(h.delta)} → {h.rating}</span>
              <span className="text-sm text-slate-300">{h.tc} · {h.reason} · {new Date(h.at).toLocaleDateString()}</span>
            </li>
          ))}
          {!history.length && <li>No matches on this page.</li>}
        </ul>
        <div className="flex gap-2"><Button disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</Button><Button disabled={history.length < 10} onClick={() => setPage(page + 1)}>Older</Button></div>
      </section>
      <section aria-label="Past seasons" className="space-y-2">
        <h2 className="font-display text-2xl">Past seasons</h2>
        <ul className="space-y-1">
          {seasons.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded border border-purple-dark bg-surface p-2">
              <strong>{s.name}</strong><span>Finished #{s.rank} · {s.rating} rating · {s.games} games</span>
              {s.claimed ? <span className="text-gold">Reward claimed ✓</span> : s.claimable ? <Button disabled={busy} onClick={() => claim(s.id)}>Claim reward</Button> : <span className="text-sm">Needs 5 ranked games for a reward</span>}
            </li>
          ))}
          {!seasons.length && <li>No finished seasons yet.</li>}
        </ul>
      </section>
    </div>
  )
}
