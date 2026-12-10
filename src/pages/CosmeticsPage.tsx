import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { useEconomy } from '../hooks/useEconomy'
import { equipCosmetic, loadOwnedCosmetics, loadTransactions, type Transaction } from '../services/economy'
import { cap, safePalette } from '../utils/economy'

export function CosmeticsPage() {
  const { cosmetics, equipped, setEquipped } = useEconomy()
  const [owned, setOwned] = useState<string[]>()
  const [history, setHistory] = useState<Transaction[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    loadOwnedCosmetics().then(setOwned, (e: Error) => setError(e.message))
    loadTransactions().then(setHistory, () => undefined)
  }, [])
  const equip = async (id: string | null) => {
    setError('')
    try { await equipCosmetic(id); setEquipped(id) } catch (e) { setError((e as Error).message) }
  }
  if (!owned) return error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>
  const mine = cosmetics.filter((c) => owned.includes(c.id))
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-gold">Cosmetics</h1>
      <p>Skins change how your pieces look in matches. They never change movement, abilities or strength.</p>
      {error && <p role="alert" className="rounded border border-red-500 p-2">{error}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <li className="space-y-1 rounded-lg border border-purple-dark bg-surface p-3 text-center">
          <strong>Classic</strong><div className="mx-auto h-16 w-16"><PieceIcon type="k" color="w" /></div>
          {equipped == null ? <p className="text-gold">Equipped</p> : <Button onClick={() => equip(null)}>Equip</Button>}
        </li>
        {mine.map((c) => {
          const pal = safePalette(c.palette)
          return (
            <li key={c.id} className="space-y-1 rounded-lg border border-purple-dark bg-surface p-3 text-center">
              <strong>{c.name}</strong> <span className="text-sm">{cap(c.rarity)}</span>
              {pal && <div className="flex justify-center gap-1">{(['w', 'b'] as const).map((side) => (
                <svg key={side} viewBox="0 0 10 10" className="size-12" aria-hidden><rect width="10" height="10" fill={side === 'w' ? '#e9e1f2' : '#76589a'} /><circle cx="5" cy="5" r="3" fill={pal[side].fill} stroke={pal[side].stroke} strokeWidth="0.8" /></svg>
              ))}</div>}
              {equipped === c.id ? <p className="text-gold">Equipped</p> : <Button onClick={() => equip(c.id)}>Equip</Button>}
            </li>
          )
        })}
      </ul>
      {!mine.length && <p>No skins yet. <Link to="/shop" className="text-gold underline">Visit the shop</Link>.</p>}
      <h2 className="font-display text-2xl">Recent transactions</h2>
      <ul className="space-y-1 text-sm">
        {history.map((t) => <li key={t.id} className="font-mono">{new Date(t.created_at).toLocaleString()} · {t.type} · {t.amount > 0 ? '+' : ''}{t.amount} {t.asset}{t.ref_id ? ` (${t.ref_id})` : ''} · {t.status}</li>)}
        {!history.length && <li>None yet.</li>}
      </ul>
    </div>
  )
}
