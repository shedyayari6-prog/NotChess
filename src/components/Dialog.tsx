import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import { Button } from './Button'

export function Dialog({ title, children, onCancel, cancelLabel, wide = false, verdict = false }: { title: string; children: ReactNode; onCancel: () => void; cancelLabel?: string; wide?: boolean; verdict?: boolean }) {
  const { t } = useI18n()
  return (
    <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className={`panel w-full ${wide ? 'max-w-4xl' : 'max-w-sm'} animate-[pop-in_0.25s_ease-out] p-5 text-center`}>
        <h2 className={verdict ? 'verdict mb-2' : 'mb-3 font-display text-2xl text-gold'}>{title}</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {children}
          <Button autoFocus onClick={onCancel}>{cancelLabel ?? t('common.cancel')}</Button>
        </div>
      </div>
    </div>
  )
}
