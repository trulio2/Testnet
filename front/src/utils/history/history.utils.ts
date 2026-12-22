import type { Candle, Timeframe } from '@/types'

export const HISTORY_PAGE_SIZE = 5000
export const HISTORY_YEARS = [1, 3, 5, 10]
export const MAX_HISTORY_CANDLES = 100_000

const DAY_MS = 86_400_000

export function toIsoDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

// When a candle opened, in UTC. Its time is in seconds.
export function formatCandleTime(time: number, timeframe: Timeframe): string {
  const iso = new Date(time * 1000).toISOString()

  return timeframe === '1d'
    ? iso.slice(0, 10)
    : iso.slice(0, 16).replace('T', ' ')
}

export function getLastYears(years: number, now: number) {
  const from = new Date(now)

  from.setUTCFullYear(from.getUTCFullYear() - years)

  return { from: toIsoDate(from.getTime()), to: toIsoDate(now) }
}

// From two included dates to a time range, or null when they don't make one.
export function parseDateRange(from: string, to: string, now: number) {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Math.min(Date.parse(`${to}T00:00:00Z`) + DAY_MS, now)

  return start < end ? { from: start, to: end } : null
}

// In time order, one per time. Pages can overlap at their edges.
export function mergeCandles(pages: Candle[][]): Candle[] {
  const byTime = new Map(
    pages.flat().map((candle) => [candle.time, candle] as const)
  )

  return [...byTime.values()].sort((a, b) => a.time - b.time)
}
