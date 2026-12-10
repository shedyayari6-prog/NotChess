import type { InputHTMLAttributes } from 'react'

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      {label}
      <input required {...props} className="input-game mt-1 w-full p-2 focus:outline-2 focus:outline-gold" />
    </label>
  )
}
