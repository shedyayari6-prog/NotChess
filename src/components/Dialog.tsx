import type { ReactNode } from 'react'
import { Button } from './Button'

export function Dialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  return (
    <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-30 grid place-items-center bg-black/70 p-4"
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className="w-full max-w-sm rounded-xl border border-gold bg-surface p-4 text-center">
        <h2 className="mb-3 font-display text-2xl">{title}</h2>
        <div className="flex justify-center gap-2">
          {children}
          <Button autoFocus onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
