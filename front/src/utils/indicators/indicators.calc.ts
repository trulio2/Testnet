import type {
  BollingerLines,
  BollingerSettings,
  Candle,
  CandleValues,
  IchimokuLines,
  IchimokuSettings,
  LinePoint,
  MacdSettings,
  MacdValues,
  MovingAverageSettings,
  PivotLevels,
  PivotPeriod,
  PivotPeriodLevels,
  PivotTimeframe,
  PivotType,
  PriceSource,
  RsiSettings,
  Timeframe
} from '@/types'
import { TIMEFRAME_SECONDS } from '../market/market.constants'

const DAY_SECONDS = 86_400

function getSourceValue(candle: Candle, source: PriceSource): number {
  const { open, high, low, close } = candle

  switch (source) {
    case 'open':
      return open
    case 'high':
      return high
    case 'low':
      return low
    case 'hl2':
      return (high + low) / 2
    case 'hlc3':
      return (high + low + close) / 3
    case 'ohlc4':
      return (open + high + low + close) / 4
    default:
      return close
  }
}

// Indexes past the last candle continue at the timeframe's spacing, which is how
// offsets and the Ichimoku cloud reach into the future.
function getTimeAt(candles: Candle[], index: number, stepSeconds: number) {
  const lastIndex = candles.length - 1

  return index <= lastIndex
    ? candles[index].time
    : candles[lastIndex].time + (index - lastIndex) * stepSeconds
}

// One result per value, undefined until there are enough of them.
export function getMovingAverageValues(
  values: number[],
  { method, length }: Pick<MovingAverageSettings, 'method' | 'length'>
): CandleValues {
  const results: CandleValues = []
  let sum = 0
  let previousEma: number | undefined

  values.forEach((value, index) => {
    sum += value

    if (index >= length) sum -= values[index - length]
    if (index < length - 1) {
      results.push(undefined)
      return
    }

    if (method === 'ema') {
      previousEma =
        previousEma === undefined
          ? sum / length
          : (value - previousEma) * (2 / (length + 1)) + previousEma
      results.push(previousEma)
    } else if (method === 'wma') {
      let weighted = 0

      for (let weight = 1; weight <= length; weight++) {
        weighted += values[index - length + weight] * weight
      }

      results.push(weighted / ((length * (length + 1)) / 2))
    } else {
      results.push(sum / length)
    }
  })

  return results
}

const getSourceValues = (candles: Candle[], source: PriceSource) =>
  candles.map((candle) => getSourceValue(candle, source))

function toShiftedPoints(
  values: CandleValues,
  offset: number,
  candles: Candle[],
  timeframe: Timeframe
): LinePoint[] {
  const step = TIMEFRAME_SECONDS[timeframe]
  const points: LinePoint[] = []

  values.forEach((value, index) => {
    const shifted = index + offset

    if (value === undefined || shifted < 0) return

    points.push({ time: getTimeAt(candles, shifted, step), value })
  })

  return points
}

export function computeMovingAverage(
  settings: MovingAverageSettings,
  candles: Candle[],
  timeframe: Timeframe
): LinePoint[] {
  const values = getSourceValues(candles, settings.source)

  return toShiftedPoints(
    getMovingAverageValues(values, settings),
    settings.offset,
    candles,
    timeframe
  )
}

// A simple average with bands some standard deviations above and below it.
export function getBollingerValues(
  values: number[],
  { length, multiplier }: Pick<BollingerSettings, 'length' | 'multiplier'>
): Record<keyof BollingerLines, CandleValues> {
  const basis = getMovingAverageValues(values, { method: 'sma', length })
  const spreads = basis.map((average, index) => {
    if (average === undefined) return undefined

    let squares = 0

    for (let i = index - length + 1; i <= index; i++) {
      squares += (values[i] - average) ** 2
    }

    return Math.sqrt(squares / length) * multiplier
  })
  const getBand = (direction: 1 | -1) =>
    basis.map((average, index) => {
      const spread = spreads[index]

      return average === undefined || spread === undefined
        ? undefined
        : average + direction * spread
    })

  return { upper: getBand(1), basis, lower: getBand(-1) }
}

export function computeBollinger(
  settings: BollingerSettings,
  candles: Candle[],
  timeframe: Timeframe
): BollingerLines {
  const { basis, lower, upper } = getBollingerValues(
    getSourceValues(candles, settings.source),
    settings
  )
  const toPoints = (values: CandleValues) =>
    toShiftedPoints(values, settings.offset, candles, timeframe)

  return {
    upper: toPoints(upper),
    basis: toPoints(basis),
    lower: toPoints(lower)
  }
}

// How much of the recent movement was up, from 0 to 100, with Wilder's smoothing.
export function getRsiValues(values: number[], length: number): CandleValues {
  let gain = 0
  let loss = 0

  return values.map((value, index) => {
    if (index === 0) return undefined

    const change = value - values[index - 1]
    const up = Math.max(change, 0)
    const down = Math.max(-change, 0)

    if (index <= length) {
      gain += up / length
      loss += down / length
    } else {
      gain = (gain * (length - 1) + up) / length
      loss = (loss * (length - 1) + down) / length
    }

    if (index < length) return undefined

    // Without any movement, neither side is stronger.
    return gain + loss === 0 ? 50 : (100 * gain) / (gain + loss)
  })
}

export const computeRsi = (
  { length, source }: RsiSettings,
  candles: Candle[]
): CandleValues => getRsiValues(getSourceValues(candles, source), length)

// The gap between a fast and a slow exponential average, and an average of that gap.
export function getMacdValues(
  values: number[],
  {
    fastLength,
    signalLength,
    slowLength
  }: Pick<MacdSettings, 'fastLength' | 'slowLength' | 'signalLength'>
): MacdValues {
  const fast = getMovingAverageValues(values, {
    method: 'ema',
    length: fastLength
  })
  const slow = getMovingAverageValues(values, {
    method: 'ema',
    length: slowLength
  })
  const macd = fast.map((value, index) => {
    const slowValue = slow[index]

    return value === undefined || slowValue === undefined
      ? undefined
      : value - slowValue
  })
  const known = macd.filter((value) => value !== undefined)
  const missing: CandleValues = Array(macd.length - known.length).fill(
    undefined
  )
  const signal = missing.concat(
    getMovingAverageValues(known, { method: 'ema', length: signalLength })
  )

  return {
    macd,
    signal,
    histogram: macd.map((value, index) => {
      const signalValue = signal[index]

      return value === undefined || signalValue === undefined
        ? undefined
        : value - signalValue
    })
  }
}

export const computeMacd = (
  settings: MacdSettings,
  candles: Candle[]
): MacdValues =>
  getMacdValues(getSourceValues(candles, settings.source), settings)

// The middle of the highest high and lowest low over the last `periods` candles.
export function getMidpoints(candles: Candle[], periods: number): CandleValues {
  return candles.map((_, index) => {
    if (index < periods - 1) return undefined

    let high = -Infinity
    let low = Infinity

    for (let i = index - periods + 1; i <= index; i++) {
      high = Math.max(high, candles[i].high)
      low = Math.min(low, candles[i].low)
    }

    return (high + low) / 2
  })
}

export function computeIchimoku(
  settings: IchimokuSettings,
  candles: Candle[],
  timeframe: Timeframe
): IchimokuLines {
  const step = TIMEFRAME_SECONDS[timeframe]
  const shift = settings.displacement - 1
  const conversion = getMidpoints(candles, settings.conversionPeriods)
  const base = getMidpoints(candles, settings.basePeriods)
  const spanB = getMidpoints(candles, settings.laggingPeriods)
  const lines: IchimokuLines = {
    conversion: [],
    base: [],
    lagging: [],
    leadingA: [],
    leadingB: []
  }

  candles.forEach((candle, index) => {
    const conversionValue = conversion[index]
    const baseValue = base[index]
    const spanBValue = spanB[index]

    if (conversionValue !== undefined) {
      lines.conversion.push({ time: candle.time, value: conversionValue })
    }

    if (baseValue !== undefined) {
      lines.base.push({ time: candle.time, value: baseValue })
    }

    if (index - shift >= 0) {
      lines.lagging.push({
        time: candles[index - shift].time,
        value: candle.close
      })
    }

    const leadTime = getTimeAt(candles, index + shift, step)

    if (conversionValue !== undefined && baseValue !== undefined) {
      lines.leadingA.push({
        time: leadTime,
        value: (conversionValue + baseValue) / 2
      })
    }

    if (spanBValue !== undefined) {
      lines.leadingB.push({ time: leadTime, value: spanBValue })
    }
  })

  return lines
}

// `previous` is the finished period the levels come from; `currentOpen` is only
// used by Woodie.
export function computePivotLevels(
  type: PivotType,
  previous: Candle,
  currentOpen: number
): PivotLevels {
  const { open, high, low, close } = previous
  const range = high - low
  const typical = (high + low + close) / 3

  switch (type) {
    case 'fibonacci':
      return {
        P: typical,
        R1: typical + 0.382 * range,
        S1: typical - 0.382 * range,
        R2: typical + 0.618 * range,
        S2: typical - 0.618 * range,
        R3: typical + range,
        S3: typical - range
      }
    case 'woodie': {
      const pivot = (high + low + 2 * currentOpen) / 4
      const r3 = high + 2 * (pivot - low)
      const s3 = low - 2 * (high - pivot)

      return {
        P: pivot,
        R1: 2 * pivot - low,
        S1: 2 * pivot - high,
        R2: pivot + range,
        S2: pivot - range,
        R3: r3,
        S3: s3,
        R4: r3 + range,
        S4: s3 - range
      }
    }
    case 'classic':
      return {
        P: typical,
        R1: 2 * typical - low,
        S1: 2 * typical - high,
        R2: typical + range,
        S2: typical - range,
        R3: typical + 2 * range,
        S3: typical - 2 * range,
        R4: typical + 3 * range,
        S4: typical - 3 * range
      }
    case 'dm': {
      let x = high + low + 2 * close

      if (close < open) x = high + 2 * low + close
      else if (close > open) x = 2 * high + low + close

      return { P: x / 4, R1: x / 2 - low, S1: x / 2 - high }
    }
    case 'camarilla': {
      const r5 = (high / low) * close

      return {
        P: typical,
        R1: close + (1.1 * range) / 12,
        S1: close - (1.1 * range) / 12,
        R2: close + (1.1 * range) / 6,
        S2: close - (1.1 * range) / 6,
        R3: close + (1.1 * range) / 4,
        S3: close - (1.1 * range) / 4,
        R4: close + (1.1 * range) / 2,
        S4: close - (1.1 * range) / 2,
        R5: r5,
        S5: close - (r5 - close)
      }
    }
    default:
      return {
        P: typical,
        R1: 2 * typical - low,
        S1: 2 * typical - high,
        R2: typical + range,
        S2: typical - range,
        R3: 2 * typical + (high - 2 * low),
        S3: 2 * typical - (2 * high - low),
        R4: 3 * typical + (high - 3 * low),
        S4: 3 * typical - (3 * high - low),
        R5: 4 * typical + (high - 4 * low),
        S5: 4 * typical - (4 * high - low)
      }
  }
}

// Each period's levels come from the one before it, so the oldest candle only
// supplies levels. The newest period runs until its calendar period ends, because
// its levels stay in force for all of it.
export function computePivotPeriods(
  periods: Candle[],
  type: PivotType,
  back: number,
  period: PivotPeriod
): PivotPeriodLevels[] {
  const results: PivotPeriodLevels[] = []

  for (let i = 1; i < periods.length; i++) {
    results.push({
      startTime: periods[i].time,
      endTime:
        periods[i + 1]?.time ?? getNextPeriodStart(period, periods[i].time),
      levels: computePivotLevels(type, periods[i - 1], periods[i].open)
    })
  }

  return results.slice(-back)
}

export function resolvePivotPeriod(
  setting: PivotTimeframe,
  timeframe: Timeframe
): PivotPeriod {
  if (setting !== 'auto') return setting

  const seconds = TIMEFRAME_SECONDS[timeframe]

  if (seconds <= 900) return 'day'

  return seconds < DAY_SECONDS ? 'week' : 'month'
}

function mergePeriods(
  candles: Candle[],
  getKey: (time: number) => number
): Map<number, Candle> {
  const periods = new Map<number, Candle>()

  for (const candle of candles) {
    const key = getKey(candle.time)
    const current = periods.get(key)

    periods.set(
      key,
      current
        ? {
            ...current,
            high: Math.max(current.high, candle.high),
            low: Math.min(current.low, candle.low),
            close: candle.close,
            volume: current.volume + candle.volume
          }
        : candle
    )
  }

  return periods
}

export function aggregateCandlesByYear(months: Candle[]): Candle[] {
  return [
    ...mergePeriods(months, (time) =>
      new Date(time * 1000).getUTCFullYear()
    ).values()
  ]
}

// Each result is stamped with the start of its period, even when the market only
// opened later in it.
export function aggregateCandles(
  candles: Candle[],
  period: PivotPeriod
): Candle[] {
  return [...mergePeriods(candles, (time) => getPeriodStart(period, time))].map(
    ([time, candle]) => ({ ...candle, time })
  )
}

// When the period containing `time` (seconds) starts. Weeks start on Monday, as they
// do on Binance.
export function getPeriodStart(period: PivotPeriod, time: number): number {
  const day = Math.floor(time / DAY_SECONDS)

  if (period === 'day') return day * DAY_SECONDS
  // 1 January 1970 was a Thursday.
  if (period === 'week') return (day - ((day + 3) % 7)) * DAY_SECONDS

  const date = new Date(time * 1000)

  return (
    Date.UTC(
      date.getUTCFullYear(),
      period === 'month' ? date.getUTCMonth() : 0,
      1
    ) / 1000
  )
}

// When the period starting at `startTime` (seconds) ends.
export function getNextPeriodStart(
  period: PivotPeriod,
  startTime: number
): number {
  if (period === 'day') return startTime + DAY_SECONDS
  if (period === 'week') return startTime + 7 * DAY_SECONDS

  const start = new Date(startTime * 1000)
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth()

  return (
    (period === 'month'
      ? Date.UTC(year, month + 1, 1)
      : Date.UTC(year + 1, 0, 1)) / 1000
  )
}
