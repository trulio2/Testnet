import { useState } from 'react'
import {
  useConditionLabel,
  useHistoryConfig,
  useLocale,
  useMoneyFormat,
  useSymbol
} from '@/modules/services'
import type { BacktestConfig, BacktestTrade } from '@/types'

const PAGE_SIZE = 100

export default function BacktestTrades({
  config: { request, strategy },
  trades,
  onSelect
}: {
  config: BacktestConfig
  trades: BacktestTrade[]
  onSelect: (trade: BacktestTrade) => void
}) {
  const { locale, t } = useLocale()
  const { formatCandleTime } = useHistoryConfig()
  const { formatMoney, formatSignedMoney } = useMoneyFormat()
  const { config: market, formatPrice, formatQty } = useSymbol(request.symbol)
  const getConditionLabel = useConditionLabel()
  const [count, setCount] = useState(PAGE_SIZE)
  const { rules } = strategy
  const left = trades.length - count
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.trades.${key}`, values)

  // Numbered as in the builder, where each side counts its own.
  const getRuleTitle = ({ ruleId, side }: BacktestTrade) =>
    t(`components.backtest.ruleTitles.${side}`, {
      number:
        rules
          .filter((rule) => rule.side === side)
          .findIndex(({ id }) => id === ruleId) + 1
    })
  const getReasons = ({ conditionIds, ruleId }: BacktestTrade) =>
    (rules.find(({ id }) => id === ruleId)?.conditions ?? []).filter(({ id }) =>
      conditionIds.includes(id)
    )

  return (
    <div className="backtest-trades">
      <h3>{text('title', { count: trades.length.toLocaleString(locale) })}</h3>
      <div className="backtest-trades-scroll">
        <table>
          <thead>
            <tr>
              <th>{text('time')}</th>
              <th>{text('rule')}</th>
              <th className="numeric">
                {text('price')} ({market.quote})
              </th>
              <th className="numeric">
                {text('quantity')} ({market.base})
              </th>
              <th className="numeric">
                {text('total')} ({market.quote})
              </th>
              <th className="numeric">
                {text('result')} ({market.quote})
              </th>
              <th>{text('why')}</th>
            </tr>
          </thead>
          <tbody>
            {trades.slice(0, count).map((trade) => {
              const time = formatCandleTime(trade.time, request.timeframe)

              return (
                <tr key={trade.id}>
                  <td>
                    <button
                      type="button"
                      title={text('show')}
                      aria-label={`${time}. ${text('show')}`}
                      onClick={() => onSelect(trade)}
                    >
                      {time}
                    </button>
                  </td>
                  <td className={trade.side === 'buy' ? 'pnl-up' : 'pnl-down'}>
                    {getRuleTitle(trade)}
                  </td>
                  <td className="numeric">{formatPrice(trade.price)}</td>
                  <td className="numeric">{formatQty(trade.qty)}</td>
                  <td className="numeric">
                    {formatMoney(trade.price * trade.qty)}
                  </td>
                  <td
                    className={`numeric ${(trade.realizedPnl ?? 0) > 0 ? 'pnl-up' : (trade.realizedPnl ?? 0) < 0 ? 'pnl-down' : ''}`}
                  >
                    {trade.realizedPnl === null
                      ? '—'
                      : formatSignedMoney(trade.realizedPnl)}
                  </td>
                  <td className="reasons">
                    {getReasons(trade).map((condition) => (
                      <div key={condition.id}>
                        {getConditionLabel(condition)}
                      </div>
                    ))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {left > 0 && (
        <button
          type="button"
          className="history-button"
          onClick={() => setCount(count + PAGE_SIZE)}
        >
          {text('more', { count: left.toLocaleString(locale) })}
        </button>
      )}
      <p>{text('note')}</p>
    </div>
  )
}
