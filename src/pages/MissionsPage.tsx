import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n, type I18n } from '../i18n'
import { claimMission, loadMissions, type Mission } from '../services/economy'
import { resetsIn } from '../utils/economy'

const TITLES = { daily: 'missions.daily', weekly: 'missions.weekly', achievement: 'missions.achievements' } as const
const reward = (m: Mission, { t, n }: I18n) => [m.gold && `${n(m.gold)} ${t('currency.gold')}`, m.gems && `${n(m.gems)} ${t('currency.gems')}`, m.fragments && `${n(m.fragments)} ${t('currency.fragments')}`].filter(Boolean).join(t('sep'))

export function MissionsPage() {
  const { setWallet } = useEconomy()
  const i18n = useI18n()
  const { t, tx } = i18n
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
  if (!missions) return error ? <p role="alert">{tx(error)}</p> : <p role="status">{t('missions.loading')}</p>
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-gold">{t('missions.title')}</h1>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{tx(error)}</p>}
      {(['daily', 'weekly', 'achievement'] as const).map((kind) => (
        <section key={kind} aria-label={t(TITLES[kind])} className="space-y-2">
          <h2 className="font-display text-2xl">{t(TITLES[kind])}{kind !== 'achievement' && <span className="ms-2 text-sm text-slate-300">{t('missions.resets', { time: resetsIn(kind, new Date(), { d: t('time.d'), h: t('time.h') }) })}</span>}</h2>
          <ul className="space-y-2">
            {missions.filter((m) => m.kind === kind).map((m) => {
              const done = m.progress >= m.target
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-purple-dark bg-surface p-3">
                  <div className="min-w-48 flex-1">
                    <strong>{tx(m.title)}</strong>
                    <div className="my-1 h-2 overflow-hidden rounded bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={m.target} aria-valuenow={m.progress} aria-label={t('missions.progress', { title: tx(m.title) })}>
                      <div className="h-full bg-gold" style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }} />
                    </div>
                    <span className="text-sm">{m.progress}/{m.target} · {t('missions.reward', { reward: reward(m, i18n) })}</span>
                  </div>
                  {m.claimed ? <span className="text-gold">{t('common.claimedCheck')}</span> : <Button disabled={!done || Boolean(busy)} onClick={() => claim(m.id)}>{t('common.claim')}</Button>}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
