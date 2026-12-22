import { useLocale, useSymbol, useTicker } from '@/modules/services'
import type { SymbolId } from '@/types'

export default function MarketStats({ symbol }: { symbol: SymbolId }) {
  const { t } = useLocale()
  const { formatPercent, formatPrice, formatVolume } = useSymbol(symbol)
  const ticker = useTicker(symbol)

  const changeDirection = (ticker?.changePercent ?? 0) >= 0 ? 'up' : 'down'

  return (
    <dl className="market-stats">
      <dt>{t('components.ticker.change')}</dt>
      <dd className={ticker ? `ticker-change-${changeDirection}` : undefined}>
        {ticker ? `${formatPercent(ticker.changePercent)}%` : '—'}
      </dd>
      <dt>{t('components.ticker.high')}</dt>
      <dd>{ticker ? formatPrice(ticker.high) : '—'}</dd>
      <dt>{t('components.ticker.low')}</dt>
      <dd>{ticker ? formatPrice(ticker.low) : '—'}</dd>
      <dt>{t('components.ticker.volume')}</dt>
      <dd>{ticker ? formatVolume(ticker.volume) : '—'}</dd>
    </dl>
  )
}
