import { Link } from 'react-router'
import { useEconomy } from '../../hooks/useEconomy'
import { CurrencyIcon } from './CurrencyIcon'

const item = (label: string, currency: 'gold' | 'gems' | 'fragments', n?: number) => (
  <span className="flex items-center gap-1" aria-label={`${label}: ${n ?? 'loading'}`}>
    <CurrencyIcon currency={currency} className="size-5" /><span>{label}</span><span className="font-mono">{n == null ? '…' : n.toLocaleString('en')}</span>
  </span>
)
export function CurrencyBar() {
  const { wallet } = useEconomy()
  return (
    <Link to="/shop" className="flex w-fit whitespace-nowrap gap-3 rounded-full border border-purple-dark bg-surface px-3 py-1 text-sm hover:border-gold" title="Gold, Gems and fragments. Open the shop">
      {item('Gold', 'gold', wallet?.gold)}{item('Gems', 'gems', wallet?.gems)}{item('Fragments', 'fragments', wallet?.fragments)}
    </Link>
  )
}
