import type {
  AverageTimeframe,
  Candle,
  ConditionTarget,
  HistoryRequest,
  HistorySource,
  MarketTarget,
  Strategy,
  Timeframe
} from '@/types'
import {
  aggregateCandles,
  computePivotLevels,
  getMovingAverageValues,
  getPeriodStart,
  TIMEFRAME_SECONDS
} from '@/utils'

// The candles of the test, and those of any larger size its conditions need. Both
// reach back before the test starts, so indicators have values from its first candle.
export interface PriceSeries {
  timeframe: Timeframe
  candles: Candle[]
  larger: Partial<Record<Timeframe, Candle[]>>
}

type AverageTarget = Extract<ConditionTarget, { type: 'movingAverage' }>
type PivotTarget = Extract<ConditionTarget, { type: 'pivot' }>

const DAY_SECONDS = 86_400
const WEEK_SECONDS = 7 * DAY_SECONDS
const PERIOD_DAYS = { day: 1, week: 7, month: 31, year: 366 }
// An exponential average never fully forgets where it started, but after this many
// lengths the difference no longer shows.
const EXPONENTIAL_WARMUP = 4
// US stocks have candles on about 252 days a year, for 6.5 hours.
const STOCK_DAYS_FACTOR = 365 / 252
const STOCK_HOURS_FACTOR = STOCK_DAYS_FACTOR * (24 / 6.5)

export function getAverageSeconds(timeframe: AverageTimeframe): number {
  return timeframe === '1w' ? WEEK_SECONDS : TIMEFRAME_SECONDS[timeframe]
}

// The candle size a target is worked out from. Weeks and longer periods are put
// together from days.
export function getSourceTimeframe(target: ConditionTarget): Timeframe | null {
  if (target.type === 'pivot') return '1d'
  if (target.type !== 'movingAverage') return null

  return target.timeframe === '1w' ? '1d' : target.timeframe
}

// How long before the test a target needs prices from, in milliseconds. Rather too
// much than too little: missing candles would leave the first signals out.
export function getWarmupMs(
  target: ConditionTarget,
  source: HistorySource
): number {
  const isContinuous = source === 'binance'
  let seconds = 0

  if (target.type === 'pivot') {
    // The period in force, the one before it, and one that may be incomplete.
    seconds = 3 * PERIOD_DAYS[target.period] * DAY_SECONDS
  } else if (target.type === 'movingAverage') {
    const step = getAverageSeconds(target.timeframe)
    const count =
      target.length * (target.method === 'ema' ? EXPONENTIAL_WARMUP : 1) + 2
    const factor =
      isContinuous || step >= WEEK_SECONDS
        ? 1
        : step >= DAY_SECONDS
          ? STOCK_DAYS_FACTOR
          : STOCK_HOURS_FACTOR

    seconds = count * step * factor
  }

  // Holidays can close the market for a few days in a row.
  return (seconds + (isContinuous ? 0 : WEEK_SECONDS)) * 1000
}

// The candle sizes some strategies need, and how long before their first candle each
// has to start.
export function getWarmups(
  strategies: Strategy[],
  { source, timeframe }: Pick<HistoryRequest, 'source' | 'timeframe'>
): Map<Timeframe, number> {
  // One candle before the first, to tell whether that one crossed something.
  const warmups = new Map([[timeframe, TIMEFRAME_SECONDS[timeframe] * 1000]])

  const conditions = strategies
    .flatMap(({ rules }) => rules)
    .flatMap((rule) => rule.conditions)

  for (const { target } of conditions) {
    const size = getSourceTimeframe(target)

    if (!size) continue

    warmups.set(
      size,
      Math.max(warmups.get(size) ?? 0, getWarmupMs(target, source))
    )
  }

  return warmups
}

// The first period is left out, because the prices may start in the middle of it.
function getFullPeriods(
  days: Candle[],
  period: Parameters<typeof aggregateCandles>[1]
) {
  return aggregateCandles(days, period).slice(1)
}

function getSourceCandles(series: PriceSeries, timeframe: Timeframe): Candle[] {
  return timeframe === series.timeframe
    ? series.candles
    : (series.larger[timeframe] ?? [])
}

// Only averages of candles that were finished when the test's candle closed.
function getAverageValues(target: AverageTarget, series: PriceSeries) {
  const candles =
    target.timeframe === '1w'
      ? getFullPeriods(getSourceCandles(series, '1d'), 'week')
      : getSourceCandles(series, target.timeframe)
  const averages = getMovingAverageValues(
    candles.map(({ close }) => close),
    target
  )
  const step = TIMEFRAME_SECONDS[series.timeframe]
  const sourceStep = getAverageSeconds(target.timeframe)
  let finished = 0

  return series.candles.map(({ time }) => {
    while (
      finished < candles.length &&
      candles[finished].time + sourceStep <= time + step
    ) {
      finished++
    }

    return finished > 0 ? averages[finished - 1] : undefined
  })
}

// The levels in force while a candle was open, which come from the period before.
function getPivotValues(target: PivotTarget, series: PriceSeries) {
  const periods = getFullPeriods(getSourceCandles(series, '1d'), target.period)
  let previousCount = 0
  let currentStart: number | undefined
  let value: number | undefined

  return series.candles.map((candle) => {
    const start = getPeriodStart(target.period, candle.time)

    if (start === currentStart) return value

    currentStart = start

    while (
      previousCount < periods.length &&
      periods[previousCount].time < start
    ) {
      previousCount++
    }

    const previous = periods.at(previousCount - 1)
    const current = periods.at(previousCount)
    // The day a test ends on has no daily candle yet.
    const open = current?.time === start ? current.open : candle.open

    value =
      previousCount > 0 && previous
        ? computePivotLevels(target.pivotType, previous, open)[target.level]
        : undefined

    return value
  })
}

// What each candle's close is compared with, undefined where it isn't known yet.
export function getTargetValues(
  target: MarketTarget,
  series: PriceSeries
): (number | undefined)[] {
  switch (target.type) {
    case 'price':
      return series.candles.map(() => target.price)
    case 'movingAverage':
      return getAverageValues(target, series)
    default:
      return getPivotValues(target, series)
  }
}
