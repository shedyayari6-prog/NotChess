import type { Wallet } from '../../services/economy'

type Currency = keyof Wallet

const ASSET: Record<Currency, string> = {
  gold: '/assets/coins.png',
  gems: '/assets/gems.png',
  fragments: '/assets/fragments.png',
}

export function CurrencyIcon({ currency, className = 'size-5' }: { currency: Currency; className?: string }) {
  return <img src={ASSET[currency]} alt="" aria-hidden="true" className={`inline-block shrink-0 object-contain align-middle ${className}`} />
}
