import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { loadTournament, loadTournaments, registerTournament, unregisterTournament, type BracketMatch, type TournamentSummary, type TournamentView } from '../services/competitive'

const roundName = (r: number, rounds: number) => (r === rounds ? 'Final' : r === rounds - 1 ? 'Semifinals' : `Round ${r}`)

function Bracket({ t }: { t: TournamentView }) {
  const rounds = Math.max(1, ...t.matches.map((m) => m.round))
  const cell = (m: BracketMatch, side: 'w' | 'b') => {
    const p = m[side]
    return <div className={`px-2 py-1 ${p && m.winner === p.id ? 'font-bold text-gold' : ''}`}>{p ? p.name : m.status === 'done' ? 'Bye' : 'TBD'}</div>
  }
  return (
    <div className="flex gap-4 overflow-x-auto pb-2" role="group" aria-label="Bracket">
      {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
        <div key={r} className="flex min-w-44 flex-col justify-around gap-2">
          <h3 className="text-center text-sm text-gold">{roundName(r, rounds)}</h3>
          {t.matches.filter((m) => m.round === r).map((m) => (
            <div key={m.id} className="rounded border border-purple-dark bg-surface">
              {cell(m, 'w')}<div className="border-t border-purple-dark" />{cell(m, 'b')}
              <p className="px-2 text-xs text-slate-300">{m.status === 'active' ? 'Playing now' : m.status === 'ready' ? 'Waiting for players' : m.status === 'done' ? 'Finished' : 'Not started'}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function TournamentsPage() {
  const [list, setList] = useState<TournamentSummary[]>()
  const [open, setOpen] = useState<TournamentView>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(() => loadTournaments().then(setList, (e: Error) => setError(e.message)), [])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => {   // keep the open bracket current
    if (!open) return
    const id = setInterval(() => loadTournament(open.id).then(setOpen, () => undefined), 10_000)
    return () => clearInterval(id)
  }, [open])
  const act = async (job: () => Promise<TournamentView | undefined>) => {
    if (busy) return
    setBusy(true); setError('')
    try { const v = await job(); if (v) setOpen(v); await refresh() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">Tournaments</h1>
      <p>Single elimination, classic chess. Brackets are seeded by rating. When your match is ready, stay on the <Link to="/online" className="text-gold underline">Online</Link> page and it starts by itself. If you do not show up within 10 minutes you may forfeit.</p>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!list && !error && <p role="status">Loading…</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list?.map((t) => (
          <li key={t.id} className="space-y-1 rounded-lg border-2 border-purple-dark bg-surface p-3">
            <h2 className="font-display text-xl">{t.name}</h2>
            <p className="text-sm">{t.status} · {t.players}/{t.maxPlayers} players · {t.tc} · prize {t.prizeGold} Gold + {t.prizeGems} Gems</p>
            {t.status === 'registration' && <p className="text-sm">Starts when full or {new Date(t.startsAt).toLocaleString()}</p>}
            {t.winner && <p className="text-gold">Winner: {t.winner}</p>}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => act(() => loadTournament(t.id))}>Bracket</Button>
              {t.status === 'registration' && (t.registered
                ? <Button disabled={busy} onClick={() => act(() => unregisterTournament(t.id))}>Leave</Button>
                : <Button disabled={busy || t.players >= t.maxPlayers} onClick={() => act(() => registerTournament(t.id))}>Register</Button>)}
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <section aria-label={`${open.name} bracket`} className="space-y-2">
          <h2 className="font-display text-2xl">{open.name}</h2>
          {open.status === 'registration'
            ? <p>The bracket is made when the tournament starts. Registered: {open.players.map((p) => p.name).join(', ') || 'nobody yet'}.</p>
            : <Bracket t={open} />}
        </section>
      )}
    </div>
  )
}
