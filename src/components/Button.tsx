import type { ButtonHTMLAttributes } from 'react'
import { play } from '../lib/sound'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'purple' | 'gold' | 'danger' }
const VARIANT = { purple: '', gold: 'btn-gold', danger: 'btn-danger' }

export function Button({ variant = 'purple', className = '', onClick, ...props }: Props) {
  return <button type="button" {...props} className={`btn-game ${VARIANT[variant]} ${className}`}
    onClick={(e) => { play('click'); onClick?.(e) }} />
}
