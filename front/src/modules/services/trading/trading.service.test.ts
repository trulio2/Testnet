import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  IMarketService,
  ITradingService,
  MarketEventListener,
  Order,
  OrderEvent,
  OrderBook,
  OrderRequest,
  SymbolId,
  Trade,
  TradeMarket
} from '@/types'
import { SYMBOLS } from '@/utils'
import { createHistory, type PricePoint } from './trading.history.fixture'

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

const { createAccount, getLiquidationPrice } = await import('./trading.engine')
const { tradingStore } = await import('./trading.store')
const { simulationStore } = await import('./simulation.store')
const { default: TradingService } = await import('./trading.service')

const MINUTE = 60_000

const order = (id: number, createdAt: number, price = 95): Order => ({
  id,
  market: 'margin',
  symbol: 'BTCUSD',
  side: 'buy',
  qty: 1,
  price,
  createdAt
})

const trade = (time: number, price = 100): Trade => ({
  id: time,
  price,
  qty: 1,
  time,
  side: 'buy'
})

function setup(points: Partial<Record<SymbolId, PricePoint[]>> = {}) {
  const listeners: MarketEventListener[] = []
  const history = createHistory(points)
  let book: OrderBook | undefined
  const getHistoryCandles = vi.fn(history.getHistoryCandles)
  const getHistoryTrades = vi.fn(history.getHistoryTrades)
  const market = {
    getSymbols: () => Object.values(SYMBOLS),
    getMarketTime: () => Date.now(),
    getLatestBook: () => book,
    isLive: () => true,
    getHistoryCandles,
    getHistoryTrades,
    subscribeMarketEvents(listener: MarketEventListener) {
      listeners.push(listener)

      return () => {}
    }
  } as unknown as IMarketService
  const service = new TradingService(market)

  service.start()

  const open = () => listeners.forEach((listener) => listener.onOpen())
  const sendTrade = (value: Trade, symbol: SymbolId = 'BTCUSD') =>
    listeners.forEach((listener) => listener.onTrade(symbol, value))

  return {
    service,
    history,
    getHistoryCandles,
    getHistoryTrades,
    open,
    sendTrade,
    setBook(value: OrderBook) {
      book = value
    },
    // The stream opening, then the first trade that starts the simulation.
    async reconnect(time = 30 * MINUTE) {
      open()
      sendTrade(trade(time))
      await flush()
    },
    sendBook: (bid: number, ask: number) =>
      listeners.forEach((listener) =>
        listener.onBook('BTCUSD', {
          bids: [{ price: bid, qty: 1 }],
          asks: [{ price: ask, qty: 1 }]
        })
      )
  }
}

function seed(orders: Order[], lastProcessedAt = 0) {
  tradingStore.setState({
    account: { ...createAccount(), openOrders: orders },
    processedAt: { spot: lastProcessedAt, futures: lastProcessedAt }
  })
  simulationStore.setState({ run: null, pausedFeeds: [] })
}

function closeAll(service: ITradingService, market: TradeMarket) {
  const request = service.readClosingRequest('BTCUSD', market)

  if (!request) throw new Error('Nothing to close')

  return service.placeOrder(request)
}

const run = () => simulationStore.getState().run
const flush = () => vi.advanceTimersByTimeAsync(0)

describe('simulation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    seed([])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const account = () => tradingStore.getState().account

  it('fills an order the market crossed while the stream was down', async () => {
    const { reconnect } = setup({ BTCUSD: [[22 * MINUTE, 90]] })

    seed([order(1, 10 * MINUTE)], 20 * MINUTE)
    await reconnect()

    expect(account().openOrders).toHaveLength(0)
    expect(account().fills[0]).toMatchObject({
      price: 95,
      liquidity: 'maker',
      time: 22 * MINUTE
    })
  })

  it('waits for a live trade before it starts', async () => {
    const { getHistoryCandles, open } = setup()

    seed([order(1, 10 * MINUTE)], 20 * MINUTE)
    open()
    await flush()

    expect(getHistoryCandles).not.toHaveBeenCalled()
    expect(run()?.status).toBe('running')
    expect(run()?.isVisible).toBe(false)
  })

  it('starts from the saved time, not the order time', async () => {
    const { reconnect } = setup({ BTCUSD: [[15 * MINUTE, 90]] })

    seed([order(1, 10 * MINUTE)], 20 * MINUTE)
    await reconnect()

    expect(account().openOrders).toHaveLength(1)
  })

  it('starts from the order when it is newer than the saved time', async () => {
    const { reconnect } = setup({ BTCUSD: [[22 * MINUTE, 90]] })

    seed([order(1, 25 * MINUTE)], 20 * MINUTE)
    await reconnect()

    expect(account().openOrders).toHaveLength(1)
  })

  it('makes no requests and shows nothing without open orders', async () => {
    const { reconnect, getHistoryCandles, getHistoryTrades } = setup()

    await reconnect()

    expect(getHistoryCandles).not.toHaveBeenCalled()
    expect(getHistoryTrades).not.toHaveBeenCalled()
    expect(run()).toBeNull()
  })

  it('only requests symbols that have something open', async () => {
    const { reconnect, getHistoryCandles } = setup()

    seed([order(1, 10 * MINUTE)], 20 * MINUTE)
    await reconnect()

    expect(
      getHistoryCandles.mock.calls.map(([symbol]) => symbol)
    ).not.toContain('USDBRL')
  })

  describe('while it runs', () => {
    const holdRequests = (context: ReturnType<typeof setup>) => {
      let release = () => {}

      context.getHistoryCandles.mockImplementationOnce(
        (symbol, interval, options) =>
          new Promise((resolve) => {
            release = () =>
              resolve(
                context.history.getHistoryCandles(symbol, interval, options)
              )
          })
      )

      return () => release()
    }

    it('holds live trades, then applies them after the history', async () => {
      const context = setup({ BTCUSD: [[22 * MINUTE, 100]] })
      const release = holdRequests(context)

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      context.open()
      context.sendTrade(trade(30 * MINUTE))
      await flush()
      context.sendTrade(trade(30 * MINUTE + 100, 90))

      expect(account().openOrders).toHaveLength(1)

      release()
      await flush()

      expect(account().openOrders).toHaveLength(0)
      expect(account().fills[0].time).toBe(30 * MINUTE + 100)
      expect(run()?.events).toHaveLength(1)
      expect(tradingStore.getState().processedAt.spot).toBe(30 * MINUTE + 100)
    })

    it('does not liquidate from the live book', async () => {
      const context = setup()

      holdRequests(context)
      tradingStore.setState({
        account: {
          ...createAccount(),
          balances: { USD: 20, BRL: 0 },
          positions: {
            BTCUSD: {
              symbol: 'BTCUSD',
              qty: 1,
              avgEntry: 100,
              updatedAt: 10 * MINUTE
            }
          }
        }
      })
      await context.reconnect()
      context.sendBook(79, 80)

      expect(account().positions.BTCUSD).toBeDefined()
    })

    it('refuses new orders', async () => {
      const context = setup()

      holdRequests(context)
      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await context.reconnect()

      expect(
        context.service.placeOrder({
          symbol: 'BTCUSD',
          side: 'buy',
          type: 'market',
          qty: 1
        })
      ).toEqual({ ok: false, reason: 'marketUnavailable' })
    })

    it('saves nothing until the end', async () => {
      const context = setup({
        BTCUSD: [[22 * MINUTE, 90]]
      })
      let release = () => {}

      context.getHistoryTrades.mockImplementationOnce(
        (symbol, options) =>
          new Promise((resolve) => {
            release = () =>
              resolve(context.history.getHistoryTrades(symbol, options))
          })
      )
      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await context.reconnect()

      expect(account().openOrders).toHaveLength(1)
      expect(tradingStore.getState().processedAt.spot).toBe(20 * MINUTE)

      release()
      await flush()

      expect(account().openOrders).toHaveLength(0)
    })

    it('runs once at a time, and again for a drop during the run', async () => {
      const context = setup()
      const release = holdRequests(context)

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await context.reconnect()
      context.open()

      const calls = context.getHistoryCandles.mock.calls.length

      await flush()
      expect(context.getHistoryCandles.mock.calls.length).toBe(calls)

      release()
      await flush()
      expect(run()?.status).toBe('running')

      context.sendTrade(trade(40 * MINUTE))
      await flush()

      expect(context.getHistoryCandles.mock.calls.length).toBeGreaterThan(calls)
      expect(run()?.status).toBe('done')
      expect(tradingStore.getState().processedAt.spot).toBe(40 * MINUTE)
    })
  })

  describe('when requests fail', () => {
    const fail = (context: ReturnType<typeof setup>) =>
      context.getHistoryCandles.mockRejectedValueOnce(new Error('offline'))

    it('shows the failure and keeps trading paused', async () => {
      const context = setup({ BTCUSD: [[22 * MINUTE, 90]] })

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      fail(context)
      await context.reconnect()

      expect(run()).toMatchObject({ status: 'failed', isVisible: true })

      context.sendTrade(trade(31 * MINUTE, 90))

      expect(account().openOrders).toHaveLength(1)
    })

    it('retries by itself and then fills', async () => {
      const context = setup({ BTCUSD: [[22 * MINUTE, 90]] })

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      fail(context)
      await context.reconnect()

      await vi.advanceTimersByTimeAsync(30_000)
      context.sendTrade(trade(31 * MINUTE))
      await flush()

      expect(account().openOrders).toHaveLength(0)
      expect(run()?.status).toBe('done')
    })

    it('retries when asked', async () => {
      const context = setup({ BTCUSD: [[22 * MINUTE, 90]] })

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      fail(context)
      await context.reconnect()

      context.service.retrySimulation()
      context.sendTrade(trade(31 * MINUTE))
      await flush()

      expect(account().openOrders).toHaveLength(0)
    })

    it('keeps no log rows from the failed attempt', async () => {
      const context = setup({ BTCUSD: [[22 * MINUTE, 90]] })

      seed([order(1, 10 * MINUTE), order(2, 10 * MINUTE, 50)], 20 * MINUTE)
      context.getHistoryCandles.mockImplementationOnce(
        context.history.getHistoryCandles
      )
      context.getHistoryCandles.mockImplementationOnce(
        context.history.getHistoryCandles
      )
      context.getHistoryCandles.mockImplementationOnce(
        context.history.getHistoryCandles
      )
      await context.reconnect()

      expect(run()?.events).toHaveLength(1)

      context.service.dismissSimulation()
      tradingStore.setState({
        account: {
          ...createAccount(),
          openOrders: [order(1, 10 * MINUTE)]
        },
        processedAt: { spot: 20 * MINUTE, futures: 20 * MINUTE }
      })
      context.getHistoryTrades.mockRejectedValueOnce(new Error('offline'))
      await context.reconnect()

      expect(run()).toMatchObject({ status: 'failed', events: [] })
    })
  })

  describe('the window', () => {
    it('shows for a gap of a minute or more, even with nothing to report', async () => {
      const { reconnect } = setup()

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await reconnect(21 * MINUTE)

      expect(run()).toMatchObject({
        status: 'done',
        isVisible: true,
        events: [],
        balances: []
      })
    })

    it('stays hidden for a quick reload with nothing to report', async () => {
      const { reconnect } = setup()

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await reconnect(20 * MINUTE + 5_000)

      expect(run()).toBeNull()
    })

    it('shows for a quick reload when something happened', async () => {
      const { reconnect } = setup({ BTCUSD: [[20 * MINUTE + 2_000, 90]] })

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await reconnect(20 * MINUTE + 5_000)

      expect(run()).toMatchObject({ status: 'done', isVisible: true })
      expect(run()?.events).toHaveLength(1)
    })

    it('reports what happened to each balance', async () => {
      const { reconnect } = setup({
        USDBRL: [[22 * MINUTE, 6]]
      })

      seed(
        [
          {
            ...order(1, 10 * MINUTE, 6),
            symbol: 'USDBRL',
            market: 'spot',
            side: 'sell',
            qty: 100
          }
        ],
        20 * MINUTE
      )

      const { USD, BRL } = account().balances

      await reconnect()

      const balances = run()?.balances ?? []

      expect(balances.map(({ currency }) => currency)).toEqual(['USD', 'BRL'])
      expect(balances[0]).toEqual({
        currency: 'USD',
        before: USD,
        after: USD - 100
      })
      expect(balances[1].before).toBe(BRL)
      expect(balances[1].after).toBeCloseTo(BRL + 600 - 600 * 0.0002)
    })

    it('goes away when dismissed', async () => {
      const { reconnect, service } = setup()

      seed([order(1, 10 * MINUTE)], 20 * MINUTE)
      await reconnect()
      service.dismissSimulation()

      expect(run()).toBeNull()
    })

    it('adds to the log when a later gap comes before it is closed', async () => {
      const { reconnect } = setup({
        BTCUSD: [
          [22 * MINUTE, 90],
          [35 * MINUTE, 40]
        ]
      })

      seed([order(1, 10 * MINUTE), order(2, 10 * MINUTE, 50)], 20 * MINUTE)
      await reconnect()
      expect(run()?.events).toHaveLength(1)

      await reconnect(40 * MINUTE)
      expect(run()?.events.map(({ price }) => price)).toEqual([95, 50])
    })
  })
})

describe('one connection down', () => {
  const stockOrder = (id: number, createdAt = 10 * MINUTE): Order => ({
    ...order(id, createdAt),
    symbol: 'NVDAUSD'
  })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    seed([])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const account = () => tradingStore.getState().account

  it.each([
    ['futures', 'NVDAUSD', 'BTCUSD'],
    ['spot', 'BTCUSD', 'NVDAUSD']
  ] as const)(
    'replays what %s missed while the other kept going',
    async (_, down, up) => {
      const { open, reconnect, sendTrade } = setup({
        [down]: [
          [30 * MINUTE, 90],
          [31 * MINUTE, 100]
        ]
      })

      seed(
        [
          { ...order(1, 10 * MINUTE), symbol: down },
          { ...order(2, 10 * MINUTE, 50), symbol: up }
        ],
        20 * MINUTE
      )
      await reconnect(21 * MINUTE)

      for (let minute = 22; minute < 40; minute++) {
        sendTrade(trade(minute * MINUTE), up)
      }

      open()
      sendTrade(trade(40 * MINUTE), down)
      await flush()

      expect(account().openOrders.map(({ id }) => id)).toEqual([2])
      expect(account().fills[0]).toMatchObject({
        symbol: down,
        price: 95,
        time: 30 * MINUTE
      })
    }
  )

  it('replays both when both were down', async () => {
    const { reconnect } = setup({
      BTCUSD: [[25 * MINUTE, 90]],
      NVDAUSD: [[23 * MINUTE, 90]]
    })

    seed([order(1, 10 * MINUTE), stockOrder(2)], 20 * MINUTE)
    await reconnect()

    expect(run()?.events.map(({ symbol }) => symbol)).toEqual([
      'NVDAUSD',
      'BTCUSD'
    ])
    expect(tradingStore.getState().processedAt).toEqual({
      spot: 30 * MINUTE,
      futures: 30 * MINUTE
    })
  })

  it('does not replay the time the other one handled live', async () => {
    const { getHistoryTrades, open, reconnect, sendTrade } = setup({
      BTCUSD: [[21 * MINUTE + 2_000, 90]]
    })

    seed([order(1, 10 * MINUTE), stockOrder(2)], 20 * MINUTE)
    await reconnect(21 * MINUTE)
    // Too soon after the last save to be saved by itself.
    sendTrade(trade(21 * MINUTE + 3_000))
    open()
    sendTrade(trade(40 * MINUTE), 'NVDAUSD')
    await flush()

    expect(getHistoryTrades).not.toHaveBeenCalled()
    expect(account().openOrders).toHaveLength(2)
  })

  it('liquidates a position that was breached while its feed was down', async () => {
    const { open, reconnect, sendTrade } = setup({
      NVDAUSD: [
        [30 * MINUTE, 90],
        [30 * MINUTE + 1_000, 70],
        [31 * MINUTE, 100]
      ]
    })

    tradingStore.setState({
      account: {
        ...createAccount(),
        balances: { USD: 20, BRL: 0 },
        openOrders: [order(1, 10 * MINUTE, 50)],
        positions: {
          NVDAUSD: {
            symbol: 'NVDAUSD',
            qty: 1,
            avgEntry: 100,
            updatedAt: 10 * MINUTE
          }
        }
      },
      processedAt: { spot: 20 * MINUTE, futures: 20 * MINUTE }
    })
    await reconnect(21 * MINUTE)
    sendTrade(trade(39 * MINUTE))
    open()
    sendTrade(trade(40 * MINUTE), 'NVDAUSD')
    await flush()

    expect(account().positions.NVDAUSD).toBeUndefined()
    expect(account().liquidationNotices[0].time).toBe(30 * MINUTE + 1_000)
  })

  describe('when only one can be loaded', () => {
    // Futures requests fail until allowed again.
    const block = (context: ReturnType<typeof setup>) => {
      let isBlocked = true

      context.getHistoryCandles.mockImplementation(
        async (symbol, interval, options) => {
          if (isBlocked && SYMBOLS[symbol].feed === 'futures') {
            throw new Error('blocked')
          }

          return context.history.getHistoryCandles(symbol, interval, options)
        }
      )

      return () => {
        isBlocked = false
      }
    }

    const points: Parameters<typeof setup>[0] = {
      BTCUSD: [[22 * MINUTE, 90]],
      NVDAUSD: [[23 * MINUTE, 90]]
    }

    it('fails as a whole first, and says what it could go on without', async () => {
      const context = setup(points)

      block(context)
      seed([order(1, 10 * MINUTE), stockOrder(2)], 20 * MINUTE)
      await context.reconnect()

      expect(run()).toMatchObject({
        status: 'failed',
        blockedSymbols: ['NVDAUSD']
      })
      expect(account().openOrders).toHaveLength(2)
    })

    it('goes on without it when asked, and keeps its orders waiting', async () => {
      const context = setup(points)

      block(context)
      seed([order(1, 10 * MINUTE), stockOrder(2)], 20 * MINUTE)
      await context.reconnect()
      context.service.continueWithoutBlocked()
      context.sendTrade(trade(31 * MINUTE, 90), 'NVDAUSD')
      context.sendTrade(trade(31 * MINUTE + 1))
      await flush()

      expect(run()).toMatchObject({
        status: 'done',
        blockedSymbols: ['NVDAUSD']
      })
      expect(account().openOrders.map(({ id }) => id)).toEqual([2])
      expect(tradingStore.getState().processedAt).toEqual({
        spot: 31 * MINUTE + 1,
        futures: 20 * MINUTE
      })

      const place = (symbol: SymbolId) =>
        context.service.placeOrder({
          symbol,
          side: 'buy',
          type: 'limit',
          qty: 1,
          price: 50
        })

      context.setBook({
        bids: [{ price: 100, qty: 1 }],
        asks: [{ price: 101, qty: 1 }]
      })
      expect(place('BTCUSD').ok).toBe(true)
      expect(place('NVDAUSD')).toEqual({
        ok: false,
        reason: 'marketUnavailable'
      })
    })

    it('catches up by itself once it can be loaded', async () => {
      const context = setup(points)
      const allow = block(context)

      seed([order(1, 10 * MINUTE), stockOrder(2)], 20 * MINUTE)
      await context.reconnect()
      context.service.continueWithoutBlocked()
      context.sendTrade(trade(31 * MINUTE))
      await flush()

      await vi.advanceTimersByTimeAsync(30_000)
      expect(run()?.status).toBe('done')
      expect(account().openOrders).toHaveLength(1)

      allow()
      await vi.advanceTimersByTimeAsync(30_000)
      context.sendTrade(trade(33 * MINUTE))
      await flush()

      expect(account().openOrders).toHaveLength(0)
      expect(account().fills[0]).toMatchObject({
        symbol: 'NVDAUSD',
        time: 23 * MINUTE
      })
      expect(simulationStore.getState().pausedFeeds).toEqual([])
      expect(run()?.blockedSymbols).toEqual([])
    })

    it('trades normally again once nothing is open on it', async () => {
      const context = setup(points)

      block(context)
      seed([stockOrder(2)], 20 * MINUTE)
      await context.reconnect()
      context.service.continueWithoutBlocked()

      expect(run()).toBeNull()

      context.service.cancelOrder(2)
      context.setBook({
        bids: [{ price: 100, qty: 1 }],
        asks: [{ price: 101, qty: 1 }]
      })

      expect(
        context.service.placeOrder({
          symbol: 'NVDAUSD',
          side: 'buy',
          type: 'limit',
          qty: 1,
          price: 50
        }).ok
      ).toBe(true)

      context.sendTrade(trade(35 * MINUTE, 40), 'NVDAUSD')

      expect(account().openOrders).toHaveLength(0)
    })
  })
})

describe('accounts saved with one time for every feed', () => {
  it('uses it for each of them', async () => {
    const { migrate } = tradingStore.persist.getOptions()
    const saved = createAccount()

    expect(
      await migrate?.({ account: saved, lastProcessedAt: 20 * MINUTE }, 6)
    ).toEqual({
      account: saved,
      processedAt: { spot: 20 * MINUTE, futures: 20 * MINUTE }
    })
  })
})

describe('saved processing time', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    seed([])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const processedAt = () => tradingStore.getState().processedAt.spot

  it('does not move before the first simulation has run', () => {
    const { sendTrade } = setup()

    seed([order(1, 10 * MINUTE, 50)], 20 * MINUTE)
    sendTrade(trade(30 * MINUTE))

    expect(processedAt()).toBe(20 * MINUTE)
  })

  it('moves with trades after the simulation, at most every 5 seconds', async () => {
    const { reconnect, sendTrade } = setup()

    seed([order(1, 10 * MINUTE, 50)], 20 * MINUTE)
    await reconnect()

    expect(processedAt()).toBe(30 * MINUTE)

    sendTrade(trade(30 * MINUTE + 4_000))
    expect(processedAt()).toBe(30 * MINUTE)

    sendTrade(trade(30 * MINUTE + 5_000))
    expect(processedAt()).toBe(30 * MINUTE + 5_000)
  })

  it('stays put without open orders', async () => {
    const { open, sendTrade } = setup()

    open()
    await flush()
    sendTrade(trade(30 * MINUTE))

    expect(processedAt()).toBe(0)
  })

  it('stays put while a failed simulation is waiting to retry', async () => {
    const { getHistoryCandles, reconnect, sendTrade } = setup()

    seed([order(1, 10 * MINUTE, 50)], 20 * MINUTE)
    getHistoryCandles.mockRejectedValueOnce(new Error('offline'))

    await reconnect()
    sendTrade(trade(31 * MINUTE))

    expect(processedAt()).toBe(20 * MINUTE)
  })

  it('stops again after a reconnect until the new gap is replayed', async () => {
    const { getHistoryCandles, reconnect, sendTrade } = setup()

    seed([order(1, 10 * MINUTE, 50)], 20 * MINUTE)
    await reconnect()

    getHistoryCandles.mockReturnValueOnce(new Promise(() => {}))
    await reconnect(40 * MINUTE)
    sendTrade(trade(50 * MINUTE))

    expect(processedAt()).toBe(30 * MINUTE)
  })
})

describe('liquidation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    seed([])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  // Liquidates near 80.4: a 20 USD balance against 1 long entered at 100.
  const seedPosition = (updatedAt = 10 * MINUTE, lastProcessedAt = 0) =>
    tradingStore.setState({
      account: {
        ...createAccount(),
        balances: { USD: 20, BRL: 0 },
        positions: {
          BTCUSD: { symbol: 'BTCUSD', qty: 1, avgEntry: 100, updatedAt }
        }
      },
      processedAt: { spot: lastProcessedAt, futures: lastProcessedAt }
    })

  const account = () => tradingStore.getState().account

  it('closes the position when the book mid reaches the price', async () => {
    const { reconnect, sendBook } = setup()

    seedPosition()
    await reconnect()

    sendBook(90, 91)
    expect(account().positions.BTCUSD).toBeDefined()

    sendBook(79, 80)
    expect(account().positions.BTCUSD).toBeUndefined()
    expect(account().fills[0]).toMatchObject({
      price: 79.5,
      isLiquidation: true
    })
    expect(account().liquidationNotices).toHaveLength(1)
  })

  it('ignores a trade print that never moves the book', async () => {
    const { reconnect, sendTrade } = setup()

    seedPosition()
    await reconnect()
    sendTrade(trade(30 * MINUTE, 50))

    expect(account().positions.BTCUSD).toBeDefined()
  })

  it('replays a position with no open orders', async () => {
    const { reconnect } = setup({
      BTCUSD: [
        [21 * MINUTE, 90],
        [21 * MINUTE + 1_000, 70]
      ]
    })

    seedPosition(10 * MINUTE, 20 * MINUTE)
    await reconnect()

    expect(account().positions.BTCUSD).toBeUndefined()
    expect(account().fills[0].time).toBe(21 * MINUTE + 1_000)
    expect(account().fills[0].price).toBeCloseTo(80 / 0.995, 2)
  })

  it('starts from the position when it is newer than the saved time', async () => {
    const { reconnect } = setup({ BTCUSD: [[25 * MINUTE, 70]] })

    seedPosition(30 * MINUTE + 5_000, 20 * MINUTE)
    await reconnect(31 * MINUTE)

    expect(account().positions.BTCUSD).toBeDefined()
  })

  it('moves the saved time for a position without open orders', async () => {
    const { reconnect } = setup()

    seedPosition(10 * MINUTE, 20 * MINUTE)
    await reconnect()

    expect(tradingStore.getState().processedAt.spot).toBe(30 * MINUTE)
  })
})

describe('fee rates', () => {
  beforeEach(() => {
    seed([])
  })

  const rates = () => tradingStore.getState().account.feeRates.BTCUSD

  it('saves valid rates and refuses invalid ones', () => {
    const { service } = setup()

    expect(
      service.setFeeRates('BTCUSD', { maker: 0.001, taker: 0.002 })
    ).toEqual({ ok: true })
    expect(rates()).toEqual({ maker: 0.001, taker: 0.002 })

    expect(service.setFeeRates('BTCUSD', { maker: NaN, taker: 0.002 })).toEqual(
      {
        ok: false,
        reason: 'invalidFeeRates'
      }
    )
    expect(rates()).toEqual({ maker: 0.001, taker: 0.002 })
  })

  it('restores the defaults for one symbol', () => {
    const { service } = setup()
    const defaults = createAccount().feeRates.BTCUSD

    service.setFeeRates('BTCUSD', { maker: 0.001, taker: 0.002 })
    service.setFeeRates('USDBRL', { maker: 0.003, taker: 0.004 })
    service.resetFeeRates('BTCUSD')

    expect(rates()).toEqual(defaults)
    expect(tradingStore.getState().account.feeRates.USDBRL).toEqual({
      maker: 0.003,
      taker: 0.004
    })
  })

  it('keeps custom rates through an account reset', () => {
    const { service } = setup()

    service.setFeeRates('BTCUSD', { maker: 0.001, taker: 0.002 })
    service.depositFunds('USD', 500)
    service.resetAccount()

    const { account } = tradingStore.getState()

    expect(account.balances.USD).toBe(createAccount().balances.USD)
    expect(account.feeRates.BTCUSD).toEqual({ maker: 0.001, taker: 0.002 })
  })
})

describe('spot', () => {
  const book = {
    bids: [{ price: 100, qty: 1000 }],
    asks: [{ price: 100, qty: 1000 }]
  }

  const setupSpot = () => {
    const context = setup()
    const market = context.service as unknown as {
      marketService: IMarketService
    }

    market.marketService.isLive = () => true
    market.marketService.getLatestBook = () => book
    context.open()

    return context
  }

  beforeEach(() => {
    seed([])
  })

  const account = () => tradingStore.getState().account

  it('sells only what open spot sells have not set aside', () => {
    const { service } = setupSpot()

    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      market: 'spot',
      qty: 3
    })
    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'sell',
      type: 'limit',
      market: 'spot',
      qty: 1,
      price: 200
    })
    closeAll(service, 'spot')

    expect(account().spot.BTCUSD?.qty).toBe(1)
    expect(account().openOrders).toHaveLength(1)
  })

  it('does nothing when there is nothing to sell', () => {
    const { service } = setupSpot()

    expect(service.readClosingRequest('BTCUSD', 'spot')).toBeNull()
    expect(account().fills).toHaveLength(0)
  })

  it('remembers the trade mode per symbol', () => {
    const { service } = setupSpot()

    service.setTradeMode('USDBRL', 'spot')

    expect(account().tradeMode).toMatchObject({
      BTCUSD: 'margin',
      USDBRL: 'spot'
    })
  })

  it('clears spot holdings and the mode on an account reset', () => {
    const { service } = setupSpot()

    service.setTradeMode('BTCUSD', 'spot')
    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      market: 'spot',
      qty: 1
    })
    service.resetAccount()

    expect(account().spot).toEqual({})
    expect(account().tradeMode.BTCUSD).toBe('margin')
  })
})

describe('stops', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    seed([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const account = () => tradingStore.getState().account
  const book = (bid: number, ask: number): OrderBook => ({
    bids: [{ price: bid, qty: 100 }],
    asks: [{ price: ask, qty: 100 }]
  })

  it('protects a live position until one of its exits fills', async () => {
    const { service, setBook, reconnect, sendTrade } = setup()

    await reconnect()
    setBook(book(99, 101))

    const result = service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1,
      exits: { stopLoss: 95, takeProfit: 120 }
    })

    expect(result.ok).toBe(true)
    expect(account().openOrders).toHaveLength(2)

    sendTrade(trade(31 * MINUTE, 96))
    expect(account().positions.BTCUSD).toBeDefined()

    setBook(book(94.5, 95.5))
    sendTrade(trade(32 * MINUTE, 95))

    expect(account().positions.BTCUSD).toBeUndefined()
    expect(account().openOrders).toEqual([])
    expect(account().fills[0]).toMatchObject({ price: 94.5, isStop: true })
  })

  it('cancels them when the position is closed by hand', async () => {
    const { service, setBook, reconnect } = setup()

    await reconnect()
    setBook(book(99, 101))
    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1,
      exits: { stopLoss: 95, takeProfit: 120 }
    })
    closeAll(service, 'margin')

    expect(account().openOrders).toEqual([])
  })

  it('goes off while the page was closed', async () => {
    const { reconnect } = setup({ BTCUSD: [[22 * MINUTE, 90]] })

    seed(
      [{ ...order(1, 10 * MINUTE), side: 'sell', isStop: true }],
      20 * MINUTE
    )
    await reconnect()

    expect(account().openOrders).toEqual([])
    expect(account().fills[0]).toMatchObject({
      price: 90,
      liquidity: 'taker',
      time: 22 * MINUTE
    })
    expect(run()?.events).toMatchObject([{ kind: 'fill', isStop: true }])
  })
})

describe('order announcements', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 30 * MINUTE })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const BOOK: OrderBook = {
    bids: [{ price: 99, qty: 1000 }],
    asks: [{ price: 101, qty: 1000 }]
  }

  // Nothing is open, so there is nothing to replay and trading starts at once.
  function setupTrading() {
    seed([])

    const context = setup()
    const events: OrderEvent[] = []

    context.setBook(BOOK)
    context.open()
    context.service.subscribeOrders((event) => events.push(event))

    return { ...context, events }
  }

  it('tells about a market order once, when it fills', () => {
    const { events, service } = setupTrading()
    const result = service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1
    })

    expect(events).toEqual([
      { kind: 'filled', fill: result.ok ? result.fill : undefined }
    ])
  })

  it('tells about a limit order when it is placed and when it fills', () => {
    const { events, sendTrade, service } = setupTrading()

    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'limit',
      qty: 1,
      price: 95
    })
    sendTrade(trade(Date.now(), 96))
    expect(events).toMatchObject([{ kind: 'placed', order: { price: 95 } }])

    sendTrade(trade(Date.now(), 95))
    sendTrade(trade(Date.now(), 94))
    expect(events).toHaveLength(2)
    expect(events[1]).toMatchObject({
      kind: 'filled',
      fill: { side: 'buy', qty: 1, price: 95 }
    })
  })

  it('tells about closing a position', () => {
    const { events, service } = setupTrading()

    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1
    })
    closeAll(service, 'margin')

    expect(events).toMatchObject([
      { kind: 'filled', fill: { side: 'buy' } },
      { kind: 'filled', fill: { side: 'sell', realizedPnl: -2 } }
    ])
  })

  it('never opens a position when the one being closed is gone', () => {
    const { events, service } = setupTrading()

    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1
    })

    const request = service.readClosingRequest('BTCUSD', 'margin')

    if (!request) throw new Error('Nothing to close')

    expect(service.placeOrder(request).ok).toBe(true)
    // Confirmed after something else closed it.
    expect(service.placeOrder(request)).toEqual({
      ok: false,
      reason: 'nothingToReduce'
    })
    expect(service.readClosingRequest('BTCUSD', 'margin')).toBeNull()
    expect(tradingStore.getState().account.positions).toEqual({})
    expect(events).toHaveLength(2)
  })

  it('says nothing about a refused order', () => {
    const { events, service } = setupTrading()

    service.placeOrder({
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1e6
    })

    expect(events).toEqual([])
  })

  it('says nothing about strategy trades from a while ago', () => {
    const { events, service } = setupTrading()
    const buy = (time: number) =>
      service.fillPastSpot({
        symbol: 'BTCUSD',
        side: 'buy',
        qty: 1,
        price: 100,
        time
      })

    expect(buy(Date.now() - 10 * MINUTE).ok).toBe(true)
    expect(events).toEqual([])
    expect(buy(Date.now()).ok).toBe(true)
    expect(events).toHaveLength(1)
  })

  it('says nothing about what filled while the page was closed', async () => {
    seed([order(1, 0)])

    const { events, reconnect, service } = {
      ...setup({ BTCUSD: [[10 * MINUTE, 90]] }),
      events: [] as OrderEvent[]
    }

    service.subscribeOrders((event) => events.push(event))
    await reconnect()

    expect(tradingStore.getState().account.fills).toHaveLength(1)
    expect(events).toEqual([])
  })

  describe('readOrderPreview', () => {
    it('says what placing the order does, without placing it', () => {
      const { events, service } = setupTrading()
      const request: OrderRequest = {
        symbol: 'BTCUSD',
        side: 'buy',
        type: 'market',
        qty: 2
      }

      service.setLeverage('BTCUSD', 10)

      const before = tradingStore.getState().account
      const preview = service.readOrderPreview(request)

      expect(tradingStore.getState().account).toBe(before)
      expect(events).toEqual([])

      const placed = service.placeOrder(request)

      if (!preview.ok || !placed.ok) throw new Error('Refused')

      expect(preview).toMatchObject({
        qty: 2,
        price: placed.fill?.price,
        value: 202,
        fee: placed.fill?.fee,
        isImmediate: true
      })
    })

    it('uses the rate a waiting order will pay', () => {
      const { service } = setupTrading()

      service.setFeeRates('BTCUSD', { maker: -0.0001, taker: 0.001 })

      const base = { symbol: 'BTCUSD', side: 'buy', qty: 1 } as const

      expect(
        service.readOrderPreview({ ...base, type: 'limit', price: 90 })
      ).toMatchObject({
        price: 90,
        fee: expect.closeTo(-0.009),
        isImmediate: false
      })
      expect(
        service.readOrderPreview({ ...base, type: 'stop', price: 110 })
      ).toMatchObject({
        price: 110,
        fee: expect.closeTo(0.11),
        isImmediate: false
      })
      // Already available, so it fills at the better price.
      expect(
        service.readOrderPreview({ ...base, type: 'limit', price: 105 })
      ).toMatchObject({ price: 101, isImmediate: true })
    })

    it('gives the liquidation price of the whole position', () => {
      const { service } = setupTrading()
      const request: OrderRequest = {
        symbol: 'BTCUSD',
        side: 'sell',
        type: 'market',
        qty: 900
      }
      const preview = service.readOrderPreview(request)

      service.placeOrder(request)

      const { account } = tradingStore.getState()

      expect(preview).toMatchObject({
        liquidationPrice: getLiquidationPrice(account, 'BTCUSD', {})
      })
      expect(
        service.readOrderPreview({ ...request, side: 'buy' })
      ).toMatchObject({ ok: true, liquidationPrice: undefined })
    })

    it('says why an order would be refused', () => {
      const { service } = setupTrading()

      expect(
        service.readOrderPreview({
          symbol: 'BTCUSD',
          side: 'buy',
          type: 'market',
          qty: NaN
        })
      ).toEqual({ ok: false, reason: 'invalidQty' })
    })
  })
})
