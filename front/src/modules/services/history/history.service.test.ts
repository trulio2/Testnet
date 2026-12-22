import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Candle,
  HistoryRequest,
  IHistoryRepository,
  IMarketService
} from '@/types'

// The store persists to localStorage, which doesn't exist under Node.
vi.hoisted(() => {
  const items = new Map<string, string>()

  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key)
    }
  })
})

const { default: HistoryError } = await import('./history.error')
const { historyStore } = await import('./history.store')
const { default: HistoryService } = await import('./history.service')

const DAY = 86_400_000
const HOUR = 3_600_000
const NOW = Date.UTC(2026, 11, 22, 12)

const candle = (time: number): Candle => ({
  time: time / 1000,
  open: 1,
  high: 1,
  low: 1,
  close: 1,
  volume: 1
})

// An exchange with a candle for every step since the listing.
function setup({ listedAt = 0, stepMs = DAY } = {}) {
  const between = (from: number, to: number) => {
    const candles: Candle[] = []

    for (
      let time = Math.ceil(Math.max(from, listedAt) / stepMs) * stepMs;
      time <= Math.min(to, NOW);
      time += stepMs
    ) {
      candles.push(candle(time))
    }

    return candles
  }
  const getHistoryCandles = vi.fn<IMarketService['getHistoryCandles']>(
    async (_symbol, _interval, { limit, startTime = 0, endTime = NOW }) =>
      between(
        startTime,
        Math.min(endTime, Math.max(startTime, listedAt) + limit * stepMs)
      ).slice(0, limit)
  )
  const fetchPage = vi.fn<IHistoryRepository['fetchPage']>(
    async (_symbol, _timeframe, { from, to }) => between(from, to).slice(-5000)
  )
  const service = new HistoryService({ fetchPage }, {
    getHistoryCandles,
    getMarketTime: () => NOW
  } as unknown as IMarketService)

  return { service, getHistoryCandles, fetchPage }
}

const request = (changes: Partial<HistoryRequest> = {}): HistoryRequest => ({
  symbol: 'NVDAUSD',
  source: 'twelveData',
  timeframe: '1d',
  from: NOW - 100 * DAY,
  to: NOW,
  ...changes
})

const times = (candles: Candle[]) => candles.map(({ time }) => time * 1000)

const initial = historyStore.getState()

describe('HistoryService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    historyStore.setState({ ...initial, apiKey: 'key' })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('from Binance', () => {
    it('joins pages in time order, without gaps or repeats', async () => {
      const { service, getHistoryCandles } = setup({ stepMs: HOUR })
      const from = NOW - 4500 * HOUR
      const result = await service.getCandles(
        request({ source: 'binance', timeframe: '1h', from })
      )

      expect(result.ok && times(result.candles)).toEqual(
        Array.from({ length: 4500 }, (_, index) => from + index * HOUR)
      )
      // One to find the first candle, then five pages.
      expect(getHistoryCandles).toHaveBeenCalledTimes(6)
    })

    it('skips the years before the symbol was listed', async () => {
      const { service, getHistoryCandles } = setup({
        listedAt: NOW - 30 * DAY
      })
      const result = await service.getCandles(
        request({ source: 'binance', from: NOW - 9000 * DAY })
      )

      expect(result.ok && result.candles.length).toBe(29)
      expect(getHistoryCandles).toHaveBeenCalledTimes(2)
    })

    it('refuses more than it can hold', async () => {
      const { service, getHistoryCandles } = setup({ stepMs: 60_000 })

      expect(
        await service.getCandles(
          request({ source: 'binance', timeframe: '1m', from: NOW - 365 * DAY })
        )
      ).toEqual({ ok: false, reason: 'tooMany' })
      expect(getHistoryCandles).toHaveBeenCalledTimes(1)
    })

    it('reports a failed request', async () => {
      const { service, getHistoryCandles } = setup()

      getHistoryCandles.mockRejectedValueOnce(new Error('offline'))

      expect(await service.getCandles(request({ source: 'binance' }))).toEqual({
        ok: false,
        reason: 'unavailable'
      })
    })
  })

  describe('from Twelve Data', () => {
    it('walks back through pages', async () => {
      const { service, fetchPage } = setup({ stepMs: HOUR })
      const from = NOW - 12_000 * HOUR
      const result = await service.getCandles(
        request({ timeframe: '1h', from })
      )

      expect(result.ok && times(result.candles)).toEqual(
        Array.from({ length: 12_000 }, (_, index) => from + index * HOUR)
      )
      expect(fetchPage).toHaveBeenCalledTimes(3)
      expect(fetchPage.mock.calls[0][0]).toBe('NVDA')
    })

    it('waits for the next minute when the limit is reached', async () => {
      const { service, fetchPage } = setup()
      const onProgress = vi.fn()

      fetchPage.mockRejectedValueOnce(new HistoryError('minuteLimit'))

      const loading = service.getCandles(request(), { onProgress })

      await vi.advanceTimersByTimeAsync(30_000)
      expect(onProgress).toHaveBeenLastCalledWith({ done: 0, isWaiting: true })
      expect(fetchPage).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(31_000)
      expect((await loading).ok).toBe(true)
      expect(fetchPage).toHaveBeenCalledTimes(2)
    })

    it('needs a key', async () => {
      const { service, fetchPage } = setup()

      historyStore.setState({ apiKey: '' })

      expect(await service.getCandles(request())).toEqual({
        ok: false,
        reason: 'missingKey'
      })
      expect(fetchPage).not.toHaveBeenCalled()
    })

    it.each(['invalidKey', 'planLimit', 'dailyLimit'] as const)(
      'passes on %s',
      async (reason) => {
        const { service, fetchPage } = setup()

        fetchPage.mockRejectedValueOnce(new HistoryError(reason))

        expect(await service.getCandles(request())).toEqual({
          ok: false,
          reason
        })
      }
    )
  })

  it('leaves out the candle that is still open', async () => {
    const { service } = setup()
    const result = await service.getCandles(request())

    expect(result.ok && times(result.candles).at(-1)).toBe(
      Date.UTC(2026, 11, 21)
    )
  })

  it('says when there are no prices in the range', async () => {
    const { service } = setup({ listedAt: NOW - 10 * DAY })

    for (const source of ['binance', 'twelveData'] as const) {
      expect(
        await service.getCandles(
          request({ source, from: NOW - 50 * DAY, to: NOW - 40 * DAY })
        )
      ).toEqual({ ok: false, reason: 'noData' })
    }
  })

  it('answers from what it already loaded', async () => {
    const { service, fetchPage } = setup()

    await service.getCandles(request())

    const result = await service.getCandles(
      request({ from: NOW - 20 * DAY, to: NOW - 10 * DAY })
    )

    expect(result.ok && result.candles.length).toBe(10)
    expect(fetchPage).toHaveBeenCalledTimes(1)

    await service.getCandles(request({ from: NOW - 200 * DAY }))
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  describe('the form', () => {
    const state = () => historyStore.getState()

    it('falls back to Binance for symbols only it has', () => {
      const { service } = setup()

      service.updateSelection({ symbol: 'TSLAUSD', source: 'twelveData' })
      expect(state().selection.source).toBe('twelveData')

      service.updateSelection({ symbol: 'BTCUSD' })
      expect(state().selection.source).toBe('binance')
    })

    it('includes both dates', async () => {
      const { service } = setup()

      service.updateSelection({ from: '2026-01-05', to: '2026-01-07' })
      await service.load()

      const { load } = state()

      expect(load.status === 'ready' && times(load.candles)).toEqual([
        Date.UTC(2026, 0, 5),
        Date.UTC(2026, 0, 6),
        Date.UTC(2026, 0, 7)
      ])
    })

    it.each([
      ['2026-02-01', '2026-01-01'],
      ['', '2026-01-01'],
      ['2027-01-01', '2027-02-01']
    ])('refuses the dates "%s" to "%s"', async (from, to) => {
      const { service } = setup()

      service.updateSelection({ from, to })
      await service.load()

      expect(state().load).toEqual({ status: 'failed', reason: 'invalidRange' })
    })

    it('drops a load when the choice changes', async () => {
      const { service, getHistoryCandles } = setup()
      let release = () => {}

      getHistoryCandles.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = () => resolve([candle(NOW - 5 * DAY)])
          })
      )

      const loading = service.load()

      service.updateSelection({ timeframe: '1h' })
      release()
      await loading

      expect(state().load).toEqual({ status: 'idle' })
    })

    it('saves the key and the choice, but not the dates or prices', async () => {
      const { service } = setup()

      service.setApiKey('  my-key ')
      await service.load()

      const saved = historyStore.persist.getOptions().partialize?.(state())

      expect(saved).toEqual({
        apiKey: 'my-key',
        selection: { symbol: 'NVDAUSD', source: 'binance', timeframe: '1d' }
      })
    })
  })
})
