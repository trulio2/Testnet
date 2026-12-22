import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Candle,
  CandleInterval,
  FetchCandlesOptions,
  IMarketService,
  MarketEventListener,
  OrderBook,
  SavedStrategy,
  StrategyRule,
  SymbolId
} from '@/types'
import { SYMBOLS, TIMEFRAME_SECONDS } from '@/utils'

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
const { liveStore } = await import('./live.store')
const { default: LiveService } = await import('./live.service')

const MINUTE = 60_000
const START = Date.UTC(2026, 0, 5, 12)

const buyBelow = (price: number): StrategyRule => ({
  id: 1,
  side: 'buy',
  minOptional: 0,
  repeat: { type: 'once' },
  size: { type: 'percentOfCapital', value: 50 },
  conditions: [
    {
      id: 2,
      isRequired: true,
      comparison: 'below',
      target: { type: 'price', price }
    }
  ]
})

const createSaved = (
  rules = [buyBelow(95)],
  startingBalance = 10_000
): SavedStrategy => ({
  id: 1,
  name: 'Test',
  template: 'blank',
  slippageRate: 0,
  strategy: { rules, startingBalance, maxInvested: null }
})

function setup({ hasTraded = true } = {}) {
  const listeners: MarketEventListener[] = []
  let book: OrderBook = {
    bids: [{ price: 100, qty: 1000 }],
    asks: [{ price: 100, qty: 1000 }]
  }
  let priceAt: (time: number) => number = () => 100

  // Each candle closes at the price of its start, so a candle is known by its time.
  const getHistoryCandles = vi.fn(
    async (
      _symbol: SymbolId,
      interval: CandleInterval,
      { limit, startTime = 0 }: FetchCandlesOptions
    ): Promise<Candle[]> => {
      const step = TIMEFRAME_SECONDS[interval as '1m'] * 1000
      const candles: Candle[] = []

      for (
        let time = Math.ceil(startTime / step) * step;
        time <= Date.now() && candles.length < limit;
        time += step
      ) {
        const price = priceAt(time)

        candles.push({
          time: time / 1000,
          open: price,
          high: price,
          low: price,
          close: price,
          volume: 1
        })
      }

      return candles
    }
  )
  const market = {
    getSymbols: () => Object.values(SYMBOLS),
    getMarketTime: () => Date.now(),
    getLatestBook: () => book,
    isLive: () => true,
    getHistoryCandles,
    getHistoryTrades: async () => [],
    subscribeMarketEvents(listener: MarketEventListener) {
      listeners.push(listener)

      return () => {}
    }
  } as unknown as IMarketService
  const trading = new TradingService(market)
  const live = new LiveService(market, trading)

  trading.start()
  live.start()
  listeners.forEach((listener) => listener.onOpen())

  const trade = () =>
    listeners.forEach((listener) =>
      listener.onTrade('BTCUSD', {
        id: 1,
        price: 100,
        qty: 1,
        time: Date.now(),
        side: 'buy'
      })
    )

  if (hasTraded) trade()

  return {
    trade,
    trading,
    live,
    getHistoryCandles,
    setPrices(next: typeof priceAt) {
      priceAt = next
    },
    setBook(price: number) {
      book = {
        bids: [{ price, qty: 1000 }],
        asks: [{ price, qty: 1000 }]
      }
    },
    // Moves the clock without anything arriving, then lets data in.
    async receiveAt(time: number) {
      vi.setSystemTime(time)
      listeners.forEach((listener) => listener.onBook('BTCUSD', book))
      await vi.advanceTimersByTimeAsync(0)
    }
  }
}

describe('live strategies', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START + 20_000)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    tradingStore.setState({ account: createAccount() })
    liveStore.setState({ runs: [], health: {} })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const account = () => tradingStore.getState().account
  const runs = () => liveStore.getState().runs
  const start = (context: ReturnType<typeof setup>, saved = createSaved()) =>
    context.live.startStrategy(saved, 'BTCUSD', '1m')

  it('buys with the account when a candle closes on its rules', async () => {
    const context = setup()

    expect(start(context)).toEqual({ ok: true })
    context.setPrices((time) => (time >= START ? 90 : 100))
    context.setBook(91)

    await context.receiveAt(START + 40_000)
    expect(account().fills).toEqual([])

    await context.receiveAt(START + MINUTE + 2_500)

    expect(account().fills).toMatchObject([
      { market: 'spot', side: 'buy', price: 91 }
    ])
    expect(account().spot.BTCUSD?.qty).toBe(runs()[0].portfolio.qty)
    expect(account().balances.USD).toBeCloseTo(
      90_000 + runs()[0].portfolio.cash
    )
  })

  it('works out missed candles at their prices when it comes back', async () => {
    const context = setup()

    start(context)
    context.setPrices((time) => (time >= START + 5 * MINUTE ? 90 : 100))
    context.setBook(130)
    await context.receiveAt(START + 30 * MINUTE)

    expect(account().fills).toMatchObject([
      { price: 90, time: START + 6 * MINUTE }
    ])
    expect(runs()[0].trades).toMatchObject([{ isMissed: true }])
    expect(runs()[0].checkedUntil).toBe(START + 30 * MINUTE)
  })

  it('asks for prices once a candle, not on every message', async () => {
    const context = setup()

    start(context)
    await context.receiveAt(START + 21_000)

    const { length } = context.getHistoryCandles.mock.calls

    await context.receiveAt(START + 30_000)
    await context.receiveAt(START + 59_000)
    expect(context.getHistoryCandles.mock.calls).toHaveLength(length)

    await context.receiveAt(START + MINUTE + 2_500)
    expect(context.getHistoryCandles.mock.calls).toHaveLength(length + 1)
  })

  it('waits for a trade to tell the time before checking or starting', async () => {
    start(setup())

    const context = setup({ hasTraded: false })

    context.live.stopStrategy(runs()[0].id, false)
    expect(start(context)).toEqual({ ok: false, reason: 'marketUnavailable' })

    liveStore.setState({ runs: [{ ...runs()[0], stopped: null }] })
    await context.receiveAt(START + MINUTE + 2_500)
    expect(context.getHistoryCandles).not.toHaveBeenCalled()

    context.trade()
    expect(context.getHistoryCandles).toHaveBeenCalled()
  })

  it('waits and tries again when prices cannot be loaded', async () => {
    const context = setup()

    start(context)
    context.setPrices(() => 90)
    context.getHistoryCandles.mockRejectedValueOnce(new Error('offline'))
    await context.receiveAt(START + MINUTE + 2_500)

    expect(liveStore.getState().health[runs()[0].id].status).toBe('failed')
    expect(account().fills).toEqual([])

    await context.receiveAt(START + MINUTE + 10_000)
    expect(account().fills).toEqual([])

    await context.receiveAt(START + MINUTE + 33_000)
    expect(liveStore.getState().health[runs()[0].id].status).toBe('waiting')
    expect(account().fills).toHaveLength(1)
  })

  it('does nothing when stopped while prices load', async () => {
    const context = setup()

    start(context)
    context.setPrices(() => 90)
    vi.setSystemTime(START + MINUTE + 2_500)

    const receiving = context.receiveAt(START + MINUTE + 2_500)

    context.live.stopStrategy(runs()[0].id, false)
    await receiving

    expect(account().fills).toEqual([])
    expect(runs()[0].stopped).not.toBeNull()
  })

  it('keeps its rules when the saved strategy changes', async () => {
    const context = setup()
    const saved = createSaved()

    start(context, saved)
    saved.strategy = { ...saved.strategy, rules: [buyBelow(1)] }
    context.setPrices(() => 90)
    await context.receiveAt(START + MINUTE + 2_500)

    expect(account().fills).toHaveLength(1)
  })

  describe('starting', () => {
    it('needs the money to be free', () => {
      const context = setup()

      expect(start(context, createSaved(undefined, 100_001))).toEqual({
        ok: false,
        reason: 'insufficientFunds'
      })
    })

    it('counts what other strategies have not spent yet', () => {
      const { live } = setup()
      const saved = createSaved(undefined, 60_000)

      expect(live.startStrategy(saved, 'BTCUSD', '1m').ok).toBe(true)
      expect(live.startStrategy(saved, 'NVDAUSD', '1m')).toEqual({
        ok: false,
        reason: 'insufficientFunds'
      })
    })

    it('allows one for each symbol, until it is stopped', () => {
      const context = setup()

      start(context)
      expect(start(context)).toEqual({ ok: false, reason: 'symbolBusy' })
      context.live.stopStrategy(runs()[0].id, false)
      expect(start(context)).toEqual({ ok: true })
      expect(new Set(runs().map(({ id }) => id)).size).toBe(2)
    })

    it('refuses a strategy with problems', () => {
      expect(start(setup(), createSaved([]))).toEqual({
        ok: false,
        reason: 'invalidStrategy'
      })
    })
  })

  describe('stopping', () => {
    const buyFirst = async () => {
      const context = setup()

      start(context)
      context.setPrices(() => 90)
      context.setBook(90)
      await context.receiveAt(START + MINUTE + 2_500)

      return context
    }

    it('keeps what it bought', async () => {
      const { live } = await buyFirst()
      const { qty } = runs()[0].portfolio

      expect(live.stopStrategy(runs()[0].id, false)).toBe(true)
      expect(account().spot.BTCUSD?.qty).toBe(qty)
      expect(runs()[0].stopped?.price).toBe(90)
    })

    it('can sell it first, leaving other coins alone', async () => {
      const { live, trading } = await buyFirst()

      trading.placeOrder({
        symbol: 'BTCUSD',
        side: 'buy',
        type: 'market',
        market: 'spot',
        qty: 3
      })

      expect(live.stopStrategy(runs()[0].id, true)).toBe(true)
      expect(account().spot.BTCUSD?.qty).toBe(3)
      expect(runs()[0].portfolio.qty).toBe(0)
      expect(runs()[0].trades).toHaveLength(2)
    })

    it('keeps running when the coins are set aside', async () => {
      const { live, trading } = await buyFirst()

      trading.placeOrder({
        symbol: 'BTCUSD',
        side: 'sell',
        type: 'limit',
        market: 'spot',
        price: 200,
        qty: runs()[0].portfolio.qty
      })

      expect(live.stopStrategy(runs()[0].id, true)).toBe(false)
      expect(runs()[0].stopped).toBeNull()
    })

    it('goes away with the account when that is reset', async () => {
      const { trading } = await buyFirst()

      trading.resetAccount()

      expect(runs()).toEqual([])
    })
  })
})
