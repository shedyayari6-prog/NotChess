import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Rich, useI18n } from '../i18n'
import { loadTournament, loadTournaments, registerTournament, unregisterTournament, type BracketMatch, type TournamentSummary, type TournamentView } from '../services/competitive'

function Bracket({ tournament }: { tournament: TournamentView }) {
  const { t } = useI18n()
  const roundName = (r: number, rounds: number) => (r === rounds ? t('tour.final') : r === rounds - 1 ? t('tour.semis') : t('tour.round', { n: r }))
  const rounds = Math.max(1, ...tournament.matches.map((m) => m.round))
  const cell = (m: BracketMatch, side: 'w' | 'b') => {
    const p = m[side]
    return <div className={`px-2 py-1 ${p && m.winner === p.id ? 'font-bold text-gold' : ''}`}>{p ? p.name : m.status === 'done' ? t('tour.bye') : t('tour.tbd')}</div>
  }
  return (
    <div className="flex gap-4 overflow-x-auto pb-2" role="group" aria-label={t('tour.bracket')}>
      {Array.from({ length: rounds }, (_, i) => i + 1).map((r) => (
        <div key={r} className="flex min-w-44 flex-col justify-around gap-2">
          <h3 className="text-center text-sm text-gold">{roundName(r, rounds)}</h3>
          {tournament.matches.filter((m) => m.round === r).map((m) => (
            <div key={m.id} className="rounded border border-purple-dark bg-surface">
              {cell(m, 'w')}<div className="border-t border-purple-dark" />{cell(m, 'b')}
              <p className="px-2 text-xs text-slate-300">{t(`tour.status.${m.status}`)}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function TournamentsPage() {
  const { t, tx, dateTime } = useI18n()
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
      <h1 className="font-display text-3xl text-gold">{t('tour.title')}</h1>
      <p><Rich text={t('tour.intro')} parts={{ link: <Link to="/online" className="text-gold underline">{t('tour.onlineLink')}</Link> }} /></p>
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      {!list && !error && <p role="status">{t('common.loading')}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list?.map((item) => (
          <li key={item.id} className="space-y-1 rounded-lg border-2 border-purple-dark bg-surface p-3">
            <h2 className="font-display text-xl">{tx(item.name)}</h2>
            <p className="text-sm">{t('tour.summary', { status: tx(item.status), players: item.players, max: item.maxPlayers, tc: item.tc, gold: item.prizeGold, gems: item.prizeGems })}</p>
            {item.status === 'registration' && <p className="text-sm">{t('tour.starts', { date: dateTime(item.startsAt) })}</p>}
            {item.winner && <p className="text-gold">{t('tour.winner', { name: item.winner })}</p>}
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => act(() => loadTournament(item.id))}>{t('tour.bracketButton')}</Button>
              {item.status === 'registration' && (item.registered
                ? <Button disabled={busy} onClick={() => act(() => unregisterTournament(item.id))}>{t('tour.leave')}</Button>
                : <Button disabled={busy || item.players >= item.maxPlayers} onClick={() => act(() => registerTournament(item.id))}>{t('tour.register')}</Button>)}
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <section aria-label={t('tour.bracketOf', { name: tx(open.name) })} className="space-y-2">
          <h2 className="font-display text-2xl">{tx(open.name)}</h2>
          {open.status === 'registration'
            ? <p>{t('tour.registered', { names: open.players.map((p) => p.name).join(t('sep')) || t('tour.nobody') })}</p>
            : <Bracket tournament={open} />}
        </section>
      )}
    </div>
  )
}
