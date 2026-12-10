import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { useAuth } from '../hooks/useAuth'
import { loadBoard, loadPosition, loadSeasonTiers, rankName, type BoardRow, type Position } from '../services/competitive'

const PAGE = 20
export function LeaderboardPage() {
  const me = useAuth().session!.user.id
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
      <h1 className="font-display text-3xl text-gold">Leaderboard</h1>
      <div className="flex gap-2" role="group" aria-label="Leaderboard">
        <Button aria-pressed={scope === 'global'} onClick={() => pick('global')}>Global</Button>
        <Button aria-pressed={scope === 'season'} onClick={() => pick('season')}>This season</Button>
      </div>
      {mine ? <p role="status">Your position: <strong className="text-gold">#{mine.pos}</strong> of {mine.total} · {mine.rating} rating · {mine.wins} wins</p>
        : mine === null && <p role="status">Play a ranked match to appear on the leaderboard.</p>}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!rows && !error && <p role="status">Loading…</p>}
      {rows && (
        <table className="w-full text-left">
          <caption className="sr-only">{scope === 'global' ? 'Global' : 'Season'} ranking</caption>
          <thead><tr className="text-gold"><th scope="col">#</th><th scope="col">Player</th><th scope="col">Rank</th><th scope="col" className="text-right">Rating</th><th scope="col" className="text-right">Wins</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player_id} className={`border-t border-purple-dark ${r.player_id === me ? 'bg-purple-dark/40 font-bold' : ''}`}>
                <td>{r.pos}</td><td>{r.display_name} <span className="text-sm text-slate-300">@{r.username}</span></td>
                <td>{rankName({ tier: r.tier, division: r.division })}</td><td className="text-right font-mono">{r.rating}</td><td className="text-right font-mono">{r.wins}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>No players on this page.</td></tr>}
          </tbody>
        </table>
      )}
      <div className="flex items-center gap-2">
        <Button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page + 1}</span>
        <Button disabled={!rows || rows.length < PAGE} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
      {scope === 'season' && (
        <section aria-label="Season rewards" className="space-y-1">
          <h2 className="font-display text-2xl">Season rewards</h2>
          <p className="text-sm">Finish the season with at least 5 ranked games to claim a reward for your final position. Claim it on your <Link to="/stats" className="text-gold underline">stats page</Link>.</p>
          <ul className="text-sm">{tiers.map((t) => (
            <li key={t.min_rank}>{t.max_rank > 100000 ? `#${t.min_rank}+` : t.min_rank === t.max_rank ? `#${t.min_rank}` : `#${t.min_rank}–${t.max_rank}`}: {t.gold} Gold, {t.gems} Gems{t.fragments ? `, ${t.fragments} fragments` : ''}{t.piece_id ? `, ${t.piece_id} piece` : ''}{t.cosmetic_id ? `, ${t.cosmetic_id} skin` : ''}</li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}
