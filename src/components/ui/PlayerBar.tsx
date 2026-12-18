import type { ReactNode } from 'react'
import type { Color } from '../../engine/types'
import { useI18n } from '../../i18n'

interface Props { name: string; color: Color; active?: boolean; online?: boolean; clock?: string; label?: string; children?: ReactNode }

export function PlayerBar({ name, color, active, online, clock, label, children }: Props) {
  const { t } = useI18n()
  return (
    <div className={`panel flex items-center gap-2 px-3 py-2 transition-shadow ${active ? 'shadow-[0_0_0_2px_#facc15,0_0_18px_rgba(250,204,21,.55)]' : ''}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-gold bg-purple-dark">
        <span className={`size-4 rounded-full border border-white ${color === 'w' ? 'bg-white' : 'bg-black'}`} />
      </span>
      <strong className="truncate">{name}</strong>
      {label && <span className="text-xs opacity-70">{label}</span>}
      {online !== undefined && <span className={`size-2.5 rounded-full ${online ? 'bg-green-400' : 'bg-red-500'}`} title={online ? t('player.online') : t('player.disconnected')} />}
      <span className="me-auto flex min-w-0 flex-wrap">{children}</span>
      {/* Clocks are digits: keep them left-to-right in every language. */}
      {clock && <span dir="ltr" className={`clock-pill ${active ? 'running' : ''}`} aria-label={t('player.clock', { color: t(`color.${color}`) })}>{clock}</span>}
    </div>
  )
}
