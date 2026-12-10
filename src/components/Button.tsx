import type { ButtonHTMLAttributes } from 'react'
import { play } from '../lib/sound'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'purple' | 'gold' | 'danger'; playSound?: boolean }
const VARIANT = { purple: '', gold: 'btn-gold', danger: 'btn-danger' }

export function Button({ variant = 'purple', className = '', onClick, playSound = true, ...props }: Props) {
  return <button type="button" {...props} className={`btn-game ${VARIANT[variant]} ${className}`}
    onClick={(e) => { if (playSound) play('click'); onClick?.(e) }} />
}
