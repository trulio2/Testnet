import { describe, expect, it } from 'vitest'
import { formatCandleTime } from './history.utils'

describe('formatCandleTime', () => {
  const time = Date.UTC(2026, 2, 17, 12, 30) / 1000

  it('shows the time of day only for candles shorter than a day', () => {
    expect(formatCandleTime(time, '1d')).toBe('2026-03-17')
    expect(formatCandleTime(time, '1h')).toBe('2026-03-17 12:30')
  })
})
