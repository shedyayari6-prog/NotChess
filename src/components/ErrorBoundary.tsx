import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n'

function Failure() {
  const { t } = useI18n()
  return (
    <div role="alert" className="mx-auto max-w-md space-y-3 p-8 text-center">
      <h1 className="font-display text-3xl text-gold">{t('error.title')}</h1>
      <p>{t('error.body')}</p>
      <button type="button" onClick={() => location.assign('/')} className="rounded-md border border-purple px-3 py-2 font-bold">{t('error.back')}</button>
    </div>
  )
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(error) }
  render() {
    return this.state.failed ? <Failure /> : this.props.children
  }
}
