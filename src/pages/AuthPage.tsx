import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { useAuth } from '../hooks/useAuth'
import { login, register, requestReset, setPassword } from '../services/account'

const TITLES = { login: 'Log in', register: 'Create account', forgot: 'Recover password', reset: 'Set a new password' }

export function AuthPage({ mode }: { mode: keyof typeof TITLES }) {
  const { session, loading } = useAuth()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <p>Loading…</p>
  if (session && (mode === 'login' || mode === 'register')) return <Navigate to="/profile" replace />
  if (mode === 'reset' && !session) {
    return <p role="alert">This recovery link is invalid or expired. <Link className="underline" to="/forgot-password">Request a new one</Link>.</p>
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    setError(''); setNotice('')
    if ('confirm' in f && f.confirm !== f.password) return setError('Passwords do not match.')
    setBusy(true)
    try {
      if (mode === 'login') await login(f.email, f.password)
      else if (mode === 'register') {
        await register(f.email, f.password, f.username.toLowerCase())
        // Same message for existing addresses, so accounts cannot be discovered.
        setNotice('Check your email to verify your account. If you already have one, log in instead.')
      } else if (mode === 'forgot') {
        await requestReset(f.email)
        setNotice('If that address has an account, a recovery link is on its way.')
      } else {
        await setPassword(f.password)
        setNotice('Password updated.')
      }
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const fresh = mode === 'register' || mode === 'reset'
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-sm space-y-3 rounded-xl border border-purple-dark bg-surface p-5">
      <h1 className="font-display text-3xl text-gold">{TITLES[mode]}</h1>
      {mode === 'register' && <Field label="Username" name="username" pattern="[A-Za-z0-9_]{3,20}" title="3 to 20 letters, numbers or underscores" />}
      {mode !== 'reset' && <Field label="Email" name="email" type="email" autoComplete="email" />}
      {mode !== 'forgot' && <Field label="Password" name="password" type="password" minLength={fresh ? 8 : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} />}
      {fresh && <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" />}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {notice && <p role="status" className="text-gold">{notice}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Working…' : TITLES[mode]}</Button>
      <p className="flex gap-4 text-sm underline">
        {mode !== 'login' && <Link to="/login">Log in</Link>}
        {mode === 'login' && <><Link to="/register">Create account</Link><Link to="/forgot-password">Forgot password?</Link></>}
      </p>
    </form>
  )
}
