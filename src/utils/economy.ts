import type { Palette } from '../services/economy'

/** A fresh key per user intent (one click). Retries of the same intent must reuse it. */
export const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `k-${Date.now()}-${Math.random().toString(36).slice(2)}`).padEnd(8, '0')

export const RARITY_COLOR: Record<string, string> = {
  common: 'border-slate-400 text-slate-200', uncommon: 'border-green-400 text-green-300', rare: 'border-sky-400 text-sky-300',
  epic: 'border-purple text-purple-300', legendary: 'border-gold text-gold', mythical: 'border-red-400 text-red-300',
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** `labels` are the translated words for Free, Gems and Gold; `format` is a locale-aware number formatter. */
export const price = (amount: number | null, currency: 'gold' | 'gems' | null, labels = { free: 'Free', gems: 'Gems', gold: 'Gold' }, format: (n: number) => string = (n) => n.toLocaleString('en')) =>
  (amount == null ? labels.free : `${format(amount)} ${currency === 'gems' ? labels.gems : labels.gold}`)

const HEX = /^#[0-9a-f]{6}$/i
/** Palettes come from the database; only plain hex colours are ever applied. */
export function safePalette(p: unknown): Palette | undefined {
  const side = (s: unknown) => {
    const v = s as { fill?: unknown; stroke?: unknown } | undefined
    return typeof v?.fill === 'string' && typeof v.stroke === 'string' && HEX.test(v.fill) && HEX.test(v.stroke) ? { fill: v.fill, stroke: v.stroke } : undefined
  }
  const w = side((p as Palette | undefined)?.w), b = side((p as Palette | undefined)?.b)
  return w && b ? { w, b } : undefined
}
export function safeImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return undefined
  if (value.startsWith('/') && !value.startsWith('//')) return value
  return /^https:\/\//i.test(value) ? value : undefined
}
/** Time until the next UTC midnight / UTC Monday, for mission reset labels. */
export function resetsIn(kind: 'daily' | 'weekly', now = new Date(), unit = { d: 'd', h: 'h' }) {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (kind === 'daily' ? 1 : (8 - (now.getUTCDay() || 7)))))
  const h = Math.floor((next.getTime() - now.getTime()) / 3_600_000)
  return h >= 24 ? `${Math.floor(h / 24)}${unit.d} ${h % 24}${unit.h}` : `${h}${unit.h}`
}
