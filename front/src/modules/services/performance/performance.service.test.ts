import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IMarketService } from '@/types'
import { SYMBOLS } from '@/utils'
import { createHistory } from '../trading/trading.history.fixture'

// The stores persist to localStorage, which doesn't exist under Node.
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

const { createAccount } = await import('../trading/trading.engine')
const { tradingStore } = await import('../trading/trading.store')
const { default: TradingService } = await import('../trading/trading.service')
const { createJournal } = await import('./performance.engine')
const { journalStore, performancePricesStore } =
  await import('./performance.store')
const { default: PerformanceService } = await import('./performance.service')

const MINUTE = 60_000
const START = Date.UTC(2026, 0, 5, 12)

function setup() {
  const history = createHistory({
    BTCUSD: Array.from({ length: 5 }, (_, index) => [
      START + index * MINUTE,
      100 + index
    ])
  })
  const getHistoryCandles = vi.fn(history.getHistoryCandles)
  const market = {
    getSymbols: () => Object.values(SYMBOLS),
    getMarketTime: () => Date.now(),
    getLatestBook: () => ({
      bids: [{ price: 100, qty: 1000 }],
      asks: [{ price: 100, qty: 1000 }]
    }),
    isLive: () => true,
    getHistoryCandles,
    subscribeMarketEvents: () => () => {}
  } as unknown as IMarketService
  const trading = new TradingService(market)
  const performance = new PerformanceService(market, trading)

  // Nothing was missed, so it can trade right away.
  Object.assign(trading, { hasUnreplayedGap: false })
  performance.start()

  return {
    trading,
    performance,
    getHistoryCandles,
    buy: () =>
      trading.placeOrder({
        symbol: 'BTCUSD',
        side: 'buy',
        type: 'market',
        qty: 1
      })
  }
}

describe('PerformanceService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    tradingStore.setState({ account: createAccount(START) })
    journalStore.setState({ journal: createJournal() })
    performancePricesStore.setState({
      prices: { status: 'loading', timeframe: '1m', loadedAt: 0, candles: {} }
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const journal = () => journalStore.getState().journal
  const prices = () => performancePricesStore.getState().prices

  it('writes down what is traded and deposited', () => {
    const { buy, trading } = setup()

    buy()
    trading.depositFunds('USD', 50)

    expect(journal().fills).toMatchObject([{ symbol: 'BTCUSD', price: 100 }])
    expect(journal().flows).toMatchObject([{ type: 'deposit', amount: 50 }])
  })

  it('picks up what happened before it started', () => {
    setup().buy()
    journalStore.setState({ journal: createJournal() })
    setup()

    expect(journal().fills).toHaveLength(1)
  })

  it('starts over with the account, even if nothing was traded', () => {
    const { trading } = setup()

    vi.setSystemTime(START + MINUTE)
    trading.resetAccount()

    expect(journal().startedAt).toBe(START + MINUTE)
  })

  it('loads only what is new after the first time', async () => {
    const { buy, getHistoryCandles, performance } = setup()

    buy()
    vi.setSystemTime(START + 2 * MINUTE)
    await performance.loadPrices()
    vi.setSystemTime(START + 3 * MINUTE)
    await performance.loadPrices()

    expect(
      getHistoryCandles.mock.calls.map(([, , options]) => options.startTime)
    ).toEqual([START, START + 4 * MINUTE])
    expect(prices()).toMatchObject({
      status: 'ready',
      loadedAt: START + 3 * MINUTE
    })
    expect(prices().candles.BTCUSD).toHaveLength(5)
  })

  it('keeps the prices it has when loading fails', async () => {
    const { buy, getHistoryCandles, performance } = setup()

    buy()
    await performance.loadPrices()
    getHistoryCandles.mockRejectedValueOnce(new Error('offline'))
    await performance.loadPrices()

    expect(prices().status).toBe('failed')
    expect(prices().candles.BTCUSD).toHaveLength(5)
  })
})
