import { useEffect, useMemo } from 'react'
import IoC from '@/modules/ioc'
import {
  type Currency,
  type IMarketService,
  type IPerformanceService,
  type ITradingService,
  type MarkPrices,
  type Performance,
  type PerformancePrices,
  SERVICES
} from '@/types'
import { formatDecimal, formatSignedDecimal } from '@/utils'
import useLocale from '../locale/useLocale'
import {
  getPastValues,
  getSummary,
  getTradeResults,
  getValueDrawdown
} from './performance.engine'

const REFRESH_MS = 60_000

const marketService = IoC.getOrCreateInstance<IMarketService>(SERVICES.MARKET)
const performanceService = IoC.getOrCreateInstance<IPerformanceService>(
  SERVICES.PERFORMANCE
)
const tradingService = IoC.getOrCreateInstance<ITradingService>(
  SERVICES.TRADING
)

// For rates, where 0.1 is 10%.
export function usePercentFormat() {
  const { locale } = useLocale()

  return {
    formatShare: (rate: number) => `${formatDecimal(rate * 100, 2, locale)}%`,
    formatSignedShare: (rate: number) =>
      `${formatSignedDecimal(rate * 100, 2, locale)}%`
  }
}

// Live prices take a moment to arrive, and until then the last candle is close enough.
function useMarks({ candles }: PerformancePrices): MarkPrices {
  return Object.fromEntries(
    // The same symbols on every render.
    marketService
      .getSymbols()
      .map(({ id }) => [
        id,
        marketService.getMarkPrice(id) ?? candles[id]?.at(-1)?.close
      ])
  )
}

export function usePerformance(currency: Currency): Performance {
  const account = tradingService.getAccount()
  const journal = performanceService.getJournal()
  const prices = performanceService.getPrices()
  const marks = useMarks(prices)

  useEffect(() => {
    const load = () => void performanceService.loadPrices()
    const timer = setInterval(load, REFRESH_MS)

    load()

    return () => clearInterval(timer)
  }, [journal])

  const results = useMemo(
    () => getTradeResults(account, journal, currency),
    [account, journal, currency]
  )
  const trades = useMemo(
    () => [...results.trades].sort((a, b) => b.time - a.time || b.id - a.id),
    [results]
  )
  const past = useMemo(
    () =>
      prices.loadedAt > 0
        ? getPastValues(account, journal, currency, prices)
        : null,
    [account, journal, currency, prices]
  )
  const summary = getSummary(account, journal, results, currency, marks)
  const last = past?.at(-1)
  const points =
    past && last
      ? [
          ...past,
          {
            time: Math.max(Math.floor(prices.loadedAt / 1000), last.time + 1),
            value: summary.value,
            putIn: 0
          }
        ].map((point) => ({
          ...point,
          // They only know what changed since, not the amount itself.
          putIn: point.putIn + summary.value - summary.profit
        }))
      : null

  return {
    summary,
    trades,
    points,
    maxDrawdown: points && getValueDrawdown(points),
    isReady: [
      ...Object.values(account.positions).map(({ symbol }) => symbol),
      ...marketService
        .getSymbols()
        .map(({ id }) => id)
        .filter((id) => account.spot[id])
    ].every((symbol) => marks[symbol] !== undefined),
    isFailed: prices.status === 'failed',
    isPartial: journal.isPartial,
    startedAt: journal.startedAt
  }
}
