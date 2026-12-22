import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  useBacktest,
  useConditionLabel,
  useHistoryConfig,
  useLocale,
  useMoneyFormat,
  useSymbol
} from '@/modules/services'
import type { BacktestConfig, BacktestResult, BacktestTrade } from '@/types'
import BacktestCharts from './BacktestCharts'
import BacktestTrades from './BacktestTrades'

// Weekends and holidays can put the first price a few days after the chosen date.
const LATE_START_MS = 7 * 86_400_000

const getTone = (value: number) =>
  value > 0 ? 'pnl-up' : value < 0 ? 'pnl-down' : ''

function Stat({
  label,
  value,
  tone = '',
  children
}: {
  label: string
  value: string
  tone?: string
  children?: ReactNode
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong className={tone}>{value}</strong>
        {children && <span>{children}</span>}
      </dd>
    </div>
  )
}

function Results({
  config,
  result
}: {
  config: BacktestConfig
  result: BacktestResult
}) {
  const { locale, t } = useLocale()
  const { formatDate } = useHistoryConfig()
  const { formatMoney, formatSignedMoney } = useMoneyFormat()
  const { request, strategy } = config
  const {
    config: market,
    formatPercent,
    formatPrice,
    formatQty
  } = useSymbol(request.symbol)
  const getConditionLabel = useConditionLabel()
  const [focus, setFocus] = useState<{ trade: BacktestTrade } | null>(null)
  const { candles, holding, lateConditions, stats, trades } = result
  const start = candles[0].time * 1000
  const end = candles[candles.length - 1].time * 1000
  const conditions = strategy.rules.flatMap((rule) => rule.conditions)
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.${key}`, values)
  const percent = (rate: number) => `${formatPercent(rate * 100)}%`
  // Without a sign, for shares and drops.
  const share = (rate: number) => percent(rate).replace('+', '')
  const money = (value: number) => `${formatMoney(value)} ${market.quote}`
  const signedMoney = (value: number) =>
    `${formatSignedMoney(value)} ${market.quote}`

  return (
    <>
      <header>
        <h2>
          {market.label} · {request.timeframe}
        </h2>
        <p>
          {t('components.history.loaded', {
            count: candles.length.toLocaleString(locale),
            from: formatDate(start),
            to: formatDate(end),
            source: t(`components.history.sources.${request.source}`)
          })}
        </p>
      </header>
      {start - request.from > LATE_START_MS && (
        <p className="history-warning">
          {t('components.history.startsLate', { date: formatDate(start) })}
        </p>
      )}
      {lateConditions.map(({ conditionId, from }) => {
        const condition = conditions.find(({ id }) => id === conditionId)

        return (
          condition && (
            <p key={conditionId} className="history-warning">
              {text(from === null ? 'neverReady' : 'readyLate', {
                condition: getConditionLabel(condition),
                date: from === null ? '' : formatDate(from * 1000)
              })}
            </p>
          )
        )
      })}
      {trades.length === 0 && (
        <p className="history-warning">{text('noTrades')}</p>
      )}
      <dl className="backtest-stats">
        <Stat
          label={text('stats.return')}
          value={percent(stats.returnRate)}
          tone={getTone(stats.returnRate)}
        >
          {text('stats.versusHold', { value: percent(stats.buyAndHoldRate) })}
        </Stat>
        <Stat label={text('stats.finalValue')} value={money(stats.finalEquity)}>
          {signedMoney(stats.profit)}
        </Stat>
        <Stat
          label={text('stats.drawdown')}
          value={share(stats.maxDrawdownRate)}
        >
          {text('stats.versusHold', {
            value: share(stats.buyAndHoldDrawdownRate)
          })}
        </Stat>
        <Stat
          label={text('stats.winRate')}
          value={stats.winRate === null ? '—' : share(stats.winRate)}
        >
          {text('stats.winRateNote')}
        </Stat>
        <Stat
          label={text('stats.trades')}
          value={trades.length.toLocaleString(locale)}
        >
          {text('stats.tradeCounts', { buys: stats.buys, sells: stats.sells })}
        </Stat>
        <Stat
          label={text('stats.profitFactor')}
          value={
            stats.profitFactor === null ? '—' : formatMoney(stats.profitFactor)
          }
        >
          {text('stats.profitFactorNote')}
        </Stat>
        <Stat label={text('stats.fees')} value={money(stats.feesPaid)} />
        <Stat
          label={text('stats.timeInvested')}
          value={share(stats.timeInvestedRate)}
        />
        <Stat
          label={text('stats.realized')}
          value={signedMoney(stats.realizedPnl)}
          tone={getTone(stats.realizedPnl)}
        />
        <Stat
          label={text('stats.stillHeld')}
          value={`${formatQty(holding.qty)} ${market.base}`}
        >
          {holding.qty > 0 &&
            text('stats.stillHeldNote', {
              price: formatPrice(holding.averagePrice),
              result: signedMoney(stats.unrealizedPnl)
            })}
        </Stat>
      </dl>
      <BacktestCharts config={config} result={result} focus={focus} />
      {trades.length > 0 && (
        <BacktestTrades
          config={config}
          trades={trades}
          onSelect={(trade) => setFocus({ trade })}
        />
      )}
    </>
  )
}

export default function BacktestSummary() {
  const { t } = useLocale()
  const { isOutdated, run } = useBacktest()
  const panelRef = useRef<HTMLElement>(null)
  const previousStatus = useRef(run.status)
  const { status } = run

  // Results can land below what's on screen, but only a new run should move it.
  useEffect(() => {
    if (previousStatus.current === 'running' && status !== 'idle') {
      panelRef.current?.scrollIntoView({ block: 'nearest' })
    }

    previousStatus.current = status
  }, [status])

  return (
    <section
      ref={panelRef}
      className={`history-panel ${status === 'ready' ? 'history-result' : 'history-empty backtest-empty'}`}
      aria-label={t('components.backtest.results')}
    >
      {run.status === 'idle' && <p>{t('components.backtest.empty')}</p>}
      {run.status === 'running' && (
        <div role="status">
          <progress
            value={run.progress.done}
            aria-label={t('components.backtest.running')}
          />
          <p>
            {t(
              run.progress.isWaiting
                ? 'components.history.waiting'
                : 'components.backtest.running'
            )}
          </p>
        </div>
      )}
      {run.status === 'failed' && (
        <p className="history-error" role="alert">
          {t(`components.history.errors.${run.reason}`)}
        </p>
      )}
      {run.status === 'ready' && (
        <>
          {isOutdated && (
            <p className="backtest-outdated" role="status">
              {t('components.backtest.outdated')}
            </p>
          )}
          <Results config={run.config} result={run.result} />
        </>
      )}
    </section>
  )
}
