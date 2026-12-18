import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { useAuth } from '../hooks/useAuth'
import { useI18n } from '../i18n'
import { login, register, requestReset, setPassword } from '../services/account'

const TITLES = { login: 'auth.login', register: 'auth.register', forgot: 'auth.forgot', reset: 'auth.reset' } as const

export function AuthPage({ mode }: { mode: keyof typeof TITLES }) {
  const { session, loading } = useAuth()
  const { t, tx } = useI18n()
  // Notices are stored as keys so they follow a language change; errors are raw server text.
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<'auth.checkEmail' | 'auth.resetSent' | 'auth.updated' | ''>('')
  const [mismatch, setMismatch] = useState(false)
  const [busy, setBusy] = useState(false)

  if (loading) return <p>{t('common.loading')}</p>
  if (session && (mode === 'login' || mode === 'register')) return <Navigate to="/profile" replace />
  if (mode === 'reset' && !session) {
    return <p role="alert">{t('auth.invalidLink')} <Link className="underline" to="/forgot-password">{t('auth.requestNew')}</Link>.</p>
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    setError(''); setNotice(''); setMismatch(false)
    if ('confirm' in f && f.confirm !== f.password) return setMismatch(true)
    setBusy(true)
    try {
      if (mode === 'login') await login(f.email, f.password)
      else if (mode === 'register') {
        await register(f.email, f.password, f.username.toLowerCase())
        // Same message for existing addresses, so accounts cannot be discovered.
        setNotice('auth.checkEmail')
      } else if (mode === 'forgot') {
        await requestReset(f.email)
        setNotice('auth.resetSent')
      } else {
        await setPassword(f.password)
        setNotice('auth.updated')
      }
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const fresh = mode === 'register' || mode === 'reset'
  return (
    <form onSubmit={submit} className="panel mx-auto w-full max-w-sm space-y-3 p-5">
      <h1 className="font-display text-3xl text-gold">{t(TITLES[mode])}</h1>
      {mode === 'register' && <Field label={t('field.username')} name="username" pattern="[A-Za-z0-9_]{3,20}" title={t('field.usernameRule')} dir="ltr" />}
      {mode !== 'reset' && <Field label={t('field.email')} name="email" type="email" autoComplete="email" dir="ltr" />}
      {mode !== 'forgot' && <Field label={t('field.password')} name="password" type="password" minLength={fresh ? 8 : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} dir="ltr" />}
      {fresh && <Field label={t('field.confirm')} name="confirm" type="password" autoComplete="new-password" dir="ltr" />}
      {mismatch && <p role="alert" className="text-red-400">{t('auth.mismatch')}</p>}
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      {notice && <p role="status" className="text-gold">{t(notice)}</p>}
      <Button type="submit" disabled={busy}>{busy ? t('common.working') : t(TITLES[mode])}</Button>
      <p className="flex gap-4 text-sm underline">
        {mode !== 'login' && <Link to="/login">{t('auth.login')}</Link>}
        {mode === 'login' && <><Link to="/register">{t('auth.register')}</Link><Link to="/forgot-password">{t('auth.forgotLink')}</Link></>}
      </p>
    </form>
  )
}
