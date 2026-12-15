import type { ReactNode } from 'react'
import { Button } from './Button'

export function Dialog({ title, children, onCancel, cancelLabel = 'Cancel', wide = false }: { title: string; children: ReactNode; onCancel: () => void; cancelLabel?: string; wide?: boolean }) {
  return (
    <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className={`panel w-full ${wide ? 'max-w-4xl' : 'max-w-sm'} animate-[pop-in_0.25s_ease-out] p-5 text-center`}>
        <h2 className={/^(VICTORY|DEFEAT|DRAW)$/.test(title) ? 'verdict mb-2' : 'mb-3 font-display text-2xl text-gold'}>{title}</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {children}
          <Button autoFocus onClick={onCancel}>{cancelLabel}</Button>
        </div>
      </div>
    </div>
  )
}
