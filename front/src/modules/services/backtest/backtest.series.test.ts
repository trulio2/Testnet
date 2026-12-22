import { describe, expect, it } from 'vitest'
import type { Candle, MarketTarget } from '@/types'
import {
  getComparedValues,
  getSourceTimeframe,
  getWarmupMs
} from './backtest.series'
import { DEFAULT_TARGETS } from './backtest.strategies'

const DAY = 86_400

// Repeatable, and moving enough for every indicator to change.
const candles: Candle[] = Array.from({ length: 1200 }, (_, index) => {
  const getPrice = (step: number) =>
    1000 + 200 * Math.sin(step / 17) + 90 * Math.sin(step / 5) + step / 4
  const open = getPrice(index - 1)
  const close = getPrice(index)

  return {
    time: index * DAY,
    open,
    high: Math.max(open, close) + 5,
    low: Math.min(open, close) - 5,
    close,
    volume: 1
  }
})

const { averageCost, price, ...others } = DEFAULT_TARGETS
const targets: MarketTarget[] = [
  ...Object.values(others),
  { ...others.movingAverage, method: 'ema' },
  { ...others.rsi, timeframe: '1w' }
]

describe('getWarmupMs', () => {
  it('needs nothing for a fixed price or the average buy price', () => {
    expect(getWarmupMs(price, 'binance')).toBe(0)
    expect(getWarmupMs(averageCost, 'binance')).toBe(0)
    expect(getSourceTimeframe(price)).toBeNull()
  })

  // Otherwise a rule would do something else depending on where a test starts.
  it.each(targets)('starts early enough for %o', (target) => {
    const index = candles.length - 1
    const { time } = candles[index]
    const from = time - getWarmupMs(target, 'binance') / 1000
    const loaded = candles.filter((candle) => candle.time >= from)
    const read = (all: Candle[]) => {
      const { subject, target: compared } = getComparedValues(target, {
        timeframe: '1d',
        candles: all,
        larger: {}
      })

      return [subject?.at(-1) ?? null, compared.at(-1)]
    }
    const [subject, compared] = read(loaded)
    const [fullSubject, fullCompared] = read(candles)

    expect(loaded.length).toBeLessThan(candles.length)
    expect(compared).toBeDefined()
    expect(Math.abs((compared ?? 0) - (fullCompared ?? 0))).toBeLessThan(0.1)
    expect(Math.abs((subject ?? 0) - (fullSubject ?? 0))).toBeLessThan(0.1)
  })
})
