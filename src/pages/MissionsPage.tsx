import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { useEconomy } from '../hooks/useEconomy'
import { claimMission, loadMissions, type Mission } from '../services/economy'
import { resetsIn } from '../utils/economy'

const TITLES = { daily: 'Daily missions', weekly: 'Weekly missions', achievement: 'Achievements' } as const
const reward = (m: Mission) => [m.gold && `${m.gold} Gold`, m.gems && `${m.gems} Gems`, m.fragments && `${m.fragments} fragments`].filter(Boolean).join(', ')

export function MissionsPage() {
  const { setWallet } = useEconomy()
  const [missions, setMissions] = useState<Mission[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const load = () => loadMissions().then(setMissions, (e: Error) => setError(e.message))
  useEffect(() => { load() }, [])
  const claim = async (id: string) => {
    if (busy) return
    setBusy(id); setError('')
    try { setWallet(await claimMission(id)) } catch (e) { setError((e as Error).message) } finally { setBusy(''); load() }
  }
  if (!missions) return error ? <p role="alert">{error}</p> : <p role="status">Loading missions…</p>
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-gold">Missions</h1>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{error}</p>}
      {(['daily', 'weekly', 'achievement'] as const).map((kind) => (
        <section key={kind} aria-label={TITLES[kind]} className="space-y-2">
          <h2 className="font-display text-2xl">{TITLES[kind]}{kind !== 'achievement' && <span className="ml-2 text-sm text-slate-300">resets in {resetsIn(kind)}</span>}</h2>
          <ul className="space-y-2">
            {missions.filter((m) => m.kind === kind).map((m) => {
              const done = m.progress >= m.target
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-purple-dark bg-surface p-3">
                  <div className="min-w-48 flex-1">
                    <strong>{m.title}</strong>
                    <div className="my-1 h-2 overflow-hidden rounded bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={m.target} aria-valuenow={m.progress} aria-label={`${m.title} progress`}>
                      <div className="h-full bg-gold" style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }} />
                    </div>
                    <span className="text-sm">{m.progress}/{m.target} · Reward: {reward(m)}</span>
                  </div>
                  {m.claimed ? <span className="text-gold">Claimed ✓</span> : <Button disabled={!done || Boolean(busy)} onClick={() => claim(m.id)}>Claim</Button>}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
