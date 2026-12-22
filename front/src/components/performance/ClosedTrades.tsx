import { useState } from 'react'
import {
  useLocale,
  useMoneyFormat,
  useSymbol,
  useWallet
} from '@/modules/services'
import type { ClosedTrade, Currency } from '@/types'

const PAGE_SIZE = 50

function TradeRow({ trade }: { trade: ClosedTrade }) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(trade.symbol)
  const { formatSignedMoney } = useMoneyFormat()
  const { formatDateTime } = useWallet()

  return (
    <tr>
      <td>{formatDateTime(trade.time)}</td>
      <td>{config.label}</td>
      <td>
        {trade.market === 'spot'
          ? t('components.orderForm.spot')
          : t(`components.ordersPanel.${trade.direction}`)}
        {trade.isLiquidation && (
          <span className="performance-note">
            {t('components.ordersPanel.liquidation')}
          </span>
        )}
      </td>
      <td className="numeric">
        {formatQty(trade.qty)} {config.base}
      </td>
      <td className="numeric">{formatPrice(trade.price)}</td>
      <td className={`numeric ${trade.result >= 0 ? 'pnl-up' : 'pnl-down'}`}>
        {formatSignedMoney(trade.result)}
      </td>
    </tr>
  )
}

export default function ClosedTrades({
  currency,
  trades
}: {
  currency: Currency
  trades: ClosedTrade[]
}) {
  const { locale, t } = useLocale()
  const [limit, setLimit] = useState(PAGE_SIZE)
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.performance.${key}`, values)

  return (
    <section className="wallet-panel" aria-label={text('trades')}>
      <header className="performance-header">
        <h2 className="wallet-panel-title">{text('trades')}</h2>
        <p>{text('tradesNote')}</p>
      </header>
      {trades.length === 0 ? (
        <p className="funds-history-empty">{text('noClosed')}</p>
      ) : (
        <div className="funds-history-scroll">
          <table className="funds-history-table">
            <thead>
              <tr>
                <th>{t('components.ordersPanel.time')}</th>
                <th>{text('symbol')}</th>
                <th>{text('position')}</th>
                <th className="numeric">{text('quantity')}</th>
                <th className="numeric">{text('closePrice')}</th>
                <th className="numeric">
                  {text('result')} ({currency})
                </th>
              </tr>
            </thead>
            <tbody>
              {trades.slice(0, limit).map((trade) => (
                <TradeRow key={trade.id} trade={trade} />
              ))}
            </tbody>
          </table>
          {trades.length > limit && (
            <button
              type="button"
              className="wallet-action performance-more"
              onClick={() => setLimit(limit + PAGE_SIZE)}
            >
              {text('showMore', {
                count: (trades.length - limit).toLocaleString(locale)
              })}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
