import { Link } from 'react-router'
import { useEconomy } from '../../hooks/useEconomy'
import { useI18n } from '../../i18n'
import { CurrencyIcon } from './CurrencyIcon'

export function CurrencyBar() {
  const { wallet } = useEconomy()
  const { t, n } = useI18n()
  const item = (currency: 'gold' | 'gems' | 'fragments', value?: number) => {
    const label = t(`currency.${currency}`)
    return (
      <span className="flex items-center gap-1" aria-label={`${label}: ${value ?? t('common.loadingShort')}`}>
        <CurrencyIcon currency={currency} className="size-5" /><span>{label}</span><span className="font-mono">{value == null ? '…' : n(value)}</span>
      </span>
    )
  }
  return (
    <Link to="/shop" className="flex w-fit whitespace-nowrap gap-3 rounded-full border border-purple-dark bg-surface px-3 py-1 text-sm hover:border-gold" title={t('currency.title')}>
      {item('gold', wallet?.gold)}{item('gems', wallet?.gems)}{item('fragments', wallet?.fragments)}
    </Link>
  )
}
