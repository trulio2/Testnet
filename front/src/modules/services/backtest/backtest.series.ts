import type {
  AverageTimeframe,
  Candle,
  CandleValues,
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
  getBollingerValues,
  getMacdValues,
  getMidpoints,
  getMovingAverageValues,
  getPeriodStart,
  getRsiValues,
  TIMEFRAME_SECONDS
} from '@/utils'

// The candles of the test, and those of any larger size its conditions need. Both
// reach back before the test starts, so indicators have values from its first candle.
export interface PriceSeries {
  timeframe: Timeframe
  candles: Candle[]
  larger: Partial<Record<Timeframe, Candle[]>>
}

// The two sides of a condition for each candle, undefined where a side isn't known yet.
export interface ComparedValues {
  // Null for the candle's close.
  subject: CandleValues | null
  target: CandleValues
}

type IchimokuTarget = Extract<ConditionTarget, { type: 'ichimoku' }>
// Worked out from the candles of the size it was given.
type CandleTarget = Extract<ConditionTarget, { timeframe: AverageTimeframe }>
type PivotTarget = Extract<ConditionTarget, { type: 'pivot' }>

const DAY_SECONDS = 86_400
const WEEK_SECONDS = 7 * DAY_SECONDS
const PERIOD_DAYS = { day: 1, week: 7, month: 31, year: 366 }
// An exponential average never fully forgets where it started, but after this many
// lengths the difference no longer shows.
const EXPONENTIAL_WARMUP = 4
// The RSI's smoothing remembers about twice as long.
const WILDER_WARMUP = 8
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
  if (!('timeframe' in target)) return null

  return target.timeframe === '1w' ? '1d' : target.timeframe
}

// How many candles a target needs before the first one it has a settled value for.
function getWarmupCandles(target: CandleTarget): number {
  switch (target.type) {
    case 'movingAverage':
      return target.length * (target.method === 'ema' ? EXPONENTIAL_WARMUP : 1)
    case 'bollinger':
      return target.length
    case 'rsi':
      return target.length * WILDER_WARMUP
    case 'macd':
      return (
        (Math.max(target.fastLength, target.slowLength) + target.signalLength) *
        EXPONENTIAL_WARMUP
      )
    case 'ichimokuCross':
      return Math.max(target.conversionPeriods, target.basePeriods)
    default:
      return (
        Math.max(
          target.conversionPeriods,
          target.basePeriods,
          target.laggingPeriods
        ) + target.displacement
      )
  }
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
  } else if ('timeframe' in target) {
    const step = getAverageSeconds(target.timeframe)
    // One to compare with, to tell a cross, and one that may be incomplete.
    const count = getWarmupCandles(target) + 2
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

// The lines as they're drawn at each candle. The cloud there comes from earlier
// candles, so none of them knows anything from later.
function getIchimokuValues(
  target: IchimokuTarget,
  candles: Candle[]
): CandleValues {
  const shift = target.displacement - 1
  const getConversion = () => getMidpoints(candles, target.conversionPeriods)
  const getBase = () => getMidpoints(candles, target.basePeriods)
  const getLeadingA = (): CandleValues => {
    const conversion = getConversion()
    const base = getBase()

    return candles.map((_, index) => {
      const a = conversion[index - shift]
      const b = base[index - shift]

      return a === undefined || b === undefined ? undefined : (a + b) / 2
    })
  }
  const getLeadingB = (): CandleValues => {
    const values = getMidpoints(candles, target.laggingPeriods)

    return candles.map((_, index) => values[index - shift])
  }

  switch (target.line) {
    case 'conversion':
      return getConversion()
    case 'base':
      return getBase()
    case 'leadingA':
      return getLeadingA()
    case 'leadingB':
      return getLeadingB()
    case 'lagging':
      return candles.map((_, index) => candles[index - shift]?.close)
    default: {
      const leadingB = getLeadingB()
      const pick = target.line === 'cloudTop' ? Math.max : Math.min

      return getLeadingA().map((a, index) => {
        const b = leadingB[index]

        return a === undefined || b === undefined ? undefined : pick(a, b)
      })
    }
  }
}

// For each of the target's own candles.
function getOwnValues(target: CandleTarget, candles: Candle[]): ComparedValues {
  const closes = candles.map(({ close }) => close)

  switch (target.type) {
    case 'movingAverage':
      return { subject: null, target: getMovingAverageValues(closes, target) }
    case 'bollinger':
      return {
        subject: null,
        target: getBollingerValues(closes, target)[target.band]
      }
    case 'ichimoku':
      return { subject: null, target: getIchimokuValues(target, candles) }
    case 'ichimokuCross':
      return {
        subject: getMidpoints(candles, target.conversionPeriods),
        target: getMidpoints(candles, target.basePeriods)
      }
    case 'rsi':
      return {
        subject: getRsiValues(closes, target.length),
        target: closes.map(() => target.level)
      }
    default: {
      const { macd, signal } = getMacdValues(closes, target)

      return {
        subject: macd,
        target: target.line === 'signal' ? signal : closes.map(() => 0)
      }
    }
  }
}

// Only values of candles that were finished when the test's candle closed.
function getFinishedValues(
  target: CandleTarget,
  series: PriceSeries
): ComparedValues {
  const candles =
    target.timeframe === '1w'
      ? getFullPeriods(getSourceCandles(series, '1d'), 'week')
      : getSourceCandles(series, target.timeframe)
  const step = TIMEFRAME_SECONDS[series.timeframe]
  const sourceStep = getAverageSeconds(target.timeframe)
  let finished = 0
  // The last finished one for each of the test's candles, or -1.
  const indexes = series.candles.map(({ time }) => {
    while (
      finished < candles.length &&
      candles[finished].time + sourceStep <= time + step
    ) {
      finished++
    }

    return finished - 1
  })
  const own = getOwnValues(target, candles)
  const align = (values: CandleValues) => indexes.map((index) => values[index])

  return {
    subject: own.subject && align(own.subject),
    target: align(own.target)
  }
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

export function getComparedValues(
  target: MarketTarget,
  series: PriceSeries
): ComparedValues {
  switch (target.type) {
    case 'price':
      return {
        subject: null,
        target: series.candles.map(() => target.price)
      }
    case 'pivot':
      return { subject: null, target: getPivotValues(target, series) }
    default:
      return getFinishedValues(target, series)
  }
}

// Whether a condition can be checked at a candle.
export const hasValues = (
  values: ComparedValues | undefined,
  index: number
): boolean =>
  values?.target[index] !== undefined &&
  (values.subject === null || values.subject[index] !== undefined)
