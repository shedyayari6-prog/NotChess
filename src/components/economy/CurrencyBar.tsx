import { Link } from 'react-router'
import { useEconomy } from '../../hooks/useEconomy'

const item = (label: string, glyph: string, color: string, n?: number) => (
  <span className="flex items-center gap-1" aria-label={`${label}: ${n ?? 'loading'}`}>
    <span className={color} aria-hidden>{glyph}</span><span className="font-mono">{n == null ? '…' : n.toLocaleString('en')}</span>
  </span>
)
export function CurrencyBar() {
  const { wallet } = useEconomy()
  return (
    <Link to="/shop" className="flex gap-3 rounded-full border border-purple-dark bg-surface px-3 py-1 text-sm hover:border-gold" title="Gold, Gems and fragments. Open the shop">
      {item('Gold', '●', 'text-gold', wallet?.gold)}{item('Gems', '◆', 'text-purple', wallet?.gems)}{item('Fragments', '◈', 'text-sky-300', wallet?.fragments)}
    </Link>
  )
}
