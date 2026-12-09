import type { InputHTMLAttributes } from 'react'

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      {label}
      <input required {...props} className="mt-1 w-full rounded-md border border-purple-dark bg-bg p-2 focus:outline-2 focus:outline-gold" />
    </label>
  )
}
