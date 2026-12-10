import type { ButtonHTMLAttributes } from 'react'
import { play } from '../lib/sound'

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props}
    onClick={(e) => { play('click'); props.onClick?.(e) }}
    className="cursor-pointer rounded-md border border-purple bg-surface px-3 py-2 font-bold hover:bg-purple-dark focus-visible:outline-2 focus-visible:outline-gold disabled:cursor-default disabled:opacity-40" />
}
