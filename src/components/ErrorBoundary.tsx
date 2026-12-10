import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(error) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 p-8 text-center">
        <h1 className="font-display text-3xl text-gold">Something went wrong</h1>
        <p>The page hit an unexpected error. Your saved data is safe.</p>
        <button type="button" onClick={() => location.assign('/')} className="rounded-md border border-purple px-3 py-2 font-bold">Back to start</button>
      </div>
    )
  }
}
