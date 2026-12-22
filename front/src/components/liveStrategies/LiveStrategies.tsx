import { useState } from 'react'
import {
  useConditionLabel,
  useLiveActions,
  useLiveStrategies,
  useLiveStrategy,
  useLocale,
  useMoneyFormat,
  useSymbol,
  useTargetLabel
} from '@/modules/services'
import type { LiveStrategy, LiveTrade } from '@/types'
import RuleSummary from '../backtest/RuleSummary'

const getTone = (value: number) =>
  value > 0 ? 'pnl-up' : value < 0 ? 'pnl-down' : ''

function LiveTrades({ run }: { run: LiveStrategy }) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(run.symbol)
  const { formatSignedMoney } = useMoneyFormat()
  const { formatDateTime } = useLiveStrategy(run)
  const getConditionLabel = useConditionLabel()
  const text = (key: string) => t(`components.backtest.trades.${key}`)

  const getReasons = ({ conditionIds, ruleId }: LiveTrade) => {
    const rule = run.strategy.rules.find(({ id }) => id === ruleId)

    return rule
      ? rule.conditions
          .filter(({ id }) => conditionIds.includes(id))
          .map(getConditionLabel)
      : [t('components.live.soldOnStop')]
  }

  return (
    <div className="backtest-trades-scroll">
      <table>
        <thead>
          <tr>
            <th>{text('time')}</th>
            <th>{t('components.ordersPanel.side')}</th>
            <th className="numeric">
              {text('price')} ({config.quote})
            </th>
            <th className="numeric">
              {text('quantity')} ({config.base})
            </th>
            <th className="numeric">
              {text('result')} ({config.quote})
            </th>
            <th>{text('why')}</th>
          </tr>
        </thead>
        <tbody>
          {[...run.trades].reverse().map((trade) => (
            <tr key={trade.id}>
              <td>{formatDateTime(trade.time * 1000)}</td>
              <td className={trade.side === 'buy' ? 'pnl-up' : 'pnl-down'}>
                {t(`components.ordersPanel.${trade.side}`)}
              </td>
              <td className="numeric">{formatPrice(trade.price)}</td>
              <td className="numeric">{formatQty(trade.qty)}</td>
              <td className={`numeric ${getTone(trade.realizedPnl ?? 0)}`}>
                {trade.realizedPnl === null
                  ? '—'
                  : formatSignedMoney(trade.realizedPnl)}
              </td>
              <td className="live-reasons">
                {getReasons(trade).join(', ')}
                {trade.isMissed && <em>{t('components.live.missed')}</em>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LiveCard({ run }: { run: LiveStrategy }) {
  const { locale, t } = useLocale()
  const { config, formatPercent, formatPrice, formatQty } = useSymbol(
    run.symbol
  )
  const { formatMoney, formatSignedMoney } = useMoneyFormat()
  const {
    equity,
    formatDateTime,
    isFailed,
    label,
    missing,
    nextCheckAt,
    profit,
    returnRate
  } = useLiveStrategy(run)
  const { remove, stop, stopAndSell } = useLiveActions()
  const getTargetLabel = useTargetLabel()
  const [hasSellFailed, setHasSellFailed] = useState(false)
  const { issue, portfolio, stopped } = run
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.live.${key}`, values)
  const status = stopped
    ? text('stoppedAt', { time: formatDateTime(stopped.time) })
    : isFailed
      ? text('failed')
      : text('nextCheck', { time: formatDateTime(nextCheckAt) })

  return (
    <article className="live-card" aria-label={label}>
      <header>
        <div>
          <h3>{label}</h3>
          <p>
            {config.label} · {run.timeframe} ·{' '}
            <span className={isFailed ? 'live-warning' : undefined}>
              {status}
            </span>
          </p>
        </div>
        <div className="strategy-line">
          {stopped ? (
            <button
              type="button"
              className="history-button"
              onClick={() => remove(run.id)}
            >
              {text('remove')}
            </button>
          ) : (
            <>
              {portfolio.qty > 0 && (
                <button
                  type="button"
                  className="history-button"
                  onClick={() => setHasSellFailed(!stopAndSell(run.id))}
                >
                  {text('stopAndSell')}
                </button>
              )}
              <button
                type="button"
                className="history-button"
                onClick={() => stop(run.id)}
              >
                {text('stop')}
              </button>
            </>
          )}
        </div>
      </header>
      <dl className="live-stats">
        <div>
          <dt>{text('value')}</dt>
          <dd>
            {formatMoney(equity)} {config.quote}
          </dd>
        </div>
        <div>
          <dt>{text('return')}</dt>
          <dd className={getTone(profit)}>
            {formatPercent(returnRate * 100)}% ({formatSignedMoney(profit)})
          </dd>
        </div>
        <div>
          <dt>{text('holding')}</dt>
          <dd>
            {portfolio.qty > 0
              ? text('holdingAt', {
                  qty: formatQty(portfolio.qty),
                  base: config.base,
                  price: formatPrice(portfolio.averagePrice)
                })
              : '—'}
          </dd>
        </div>
        <div>
          <dt>{text('cash')}</dt>
          <dd>
            {formatMoney(portfolio.cash)} {config.quote}
          </dd>
        </div>
      </dl>
      {hasSellFailed && !stopped && (
        <p className="strategy-problem" role="alert">
          {text('sellFailed')}
        </p>
      )}
      {missing.length > 0 && (
        <p className="live-warning">
          {text('missing', {
            // Conditions can use the same indicator with different levels.
            targets: [...new Set(missing.map(getTargetLabel))].join(', ')
          })}
        </p>
      )}
      {issue && !stopped && (
        <p className="live-warning">
          {text(`issues.${issue.reason}`, {
            time: formatDateTime(issue.time),
            side: t(`components.ordersPanel.${issue.side}`).toLowerCase(),
            base: config.base,
            quote: config.quote
          })}
        </p>
      )}
      <details>
        <summary>{text('rules')}</summary>
        <RuleSummary rules={run.strategy.rules} symbol={run.symbol} />
      </details>
      <details>
        <summary>
          {text('trades', { count: run.tradeCount.toLocaleString(locale) })}
        </summary>
        {run.trades.length > 0 ? (
          <LiveTrades run={run} />
        ) : (
          <p>{text('noTrades')}</p>
        )}
      </details>
    </article>
  )
}

export default function LiveStrategies() {
  const { t } = useLocale()
  const runs = useLiveStrategies()

  if (runs.length === 0) return null

  return (
    <section
      className="history-panel live-strategies"
      aria-label={t('components.live.title')}
    >
      <h2>{t('components.live.title')}</h2>
      {runs.map((run) => (
        <LiveCard key={run.id} run={run} />
      ))}
      <p>{t('components.live.note')}</p>
    </section>
  )
}
