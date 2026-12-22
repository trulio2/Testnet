import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  BacktestConfig,
  Candle,
  ConditionTarget,
  IHistoryService,
  Strategy,
  Timeframe
} from '@/types'
import { TIMEFRAME_SECONDS } from '@/utils'

// The store persists to localStorage, which doesn't exist under Node.
const saved = vi.hoisted(() => {
  const items = new Map<string, string>()

  vi.stubGlobal('window', {
    location: { origin: 'https://example.test', pathname: '/Testnet/' },
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key)
    }
  })

  return items
})

const { backtestStore } = await import('./backtest.store')
const { default: BacktestService } = await import('./backtest.service')

const DAY = 86_400_000
const FROM = Date.UTC(2025, 0, 1)
const TO = Date.UTC(2025, 1, 1)

const createStrategy = (...targets: ConditionTarget[]): Strategy => ({
  startingBalance: 1000,
  maxInvested: null,
  rules: [
    {
      id: 1,
      side: 'buy',
      minOptional: 0,
      repeat: { type: 'once' },
      size: { type: 'amount', value: 100 },
      conditions: targets.map((target, index) => ({
        id: index + 1,
        isRequired: true,
        comparison: 'below',
        target
      }))
    }
  ]
})

const createConfig = (
  strategy: Strategy,
  request: Partial<BacktestConfig['request']> = {}
): BacktestConfig => ({
  feeRate: 0,
  slippageRate: 0,
  strategy,
  request: {
    symbol: 'BTCUSD',
    source: 'binance',
    timeframe: '1h',
    from: FROM,
    to: TO,
    ...request
  }
})

const flat = (timeframe: Timeframe, from: number, to: number): Candle[] => {
  const step = TIMEFRAME_SECONDS[timeframe]
  const candles: Candle[] = []

  for (let time = Math.ceil(from / 1000 / step) * step; time < to / 1000;) {
    candles.push({ time, open: 10, high: 10, low: 10, close: 10, volume: 1 })
    time += step
  }

  return candles
}

function setup() {
  const getCandles = vi.fn<IHistoryService['getCandles']>(
    async ({ from, timeframe, to }) => ({
      ok: true,
      candles: flat(timeframe, from, to)
    })
  )
  const getRequest = vi.fn<IHistoryService['getRequest']>(
    () => createConfig(createStrategy()).request
  )
  const updateSelection = vi.fn<IHistoryService['updateSelection']>()
  const service = new BacktestService({
    getCandles,
    getRequest,
    updateSelection,
    readSelection: () => ({ symbol: 'NVDAUSD', timeframe: '4h' })
  } as unknown as IHistoryService)
  // How many days before the test each size was asked for.
  const getWarmupDays = () =>
    Object.fromEntries(
      getCandles.mock.calls.map(([{ from, timeframe }]) => [
        timeframe,
        (FROM - from) / DAY
      ])
    )

  return { service, getCandles, getRequest, getWarmupDays, updateSelection }
}

const sma = (
  length: number,
  timeframe: Extract<ConditionTarget, { type: 'movingAverage' }>['timeframe']
): ConditionTarget => ({
  type: 'movingAverage',
  method: 'sma',
  length,
  timeframe
})
const weeklyPivot: ConditionTarget = {
  type: 'pivot',
  pivotType: 'fibonacci',
  period: 'week',
  level: 'S3'
}

describe('loading prices', () => {
  it('loads one size when nothing else is needed', async () => {
    const { getWarmupDays, service } = setup()
    const outcome = await service.run(
      createConfig(createStrategy({ type: 'price', price: 11 }))
    )

    expect(getWarmupDays()).toEqual({ '1h': 1 / 24 })
    expect(outcome.ok && outcome.result.candles[0].time).toBe(FROM / 1000)
    expect(outcome.ok && outcome.result.trades).toHaveLength(1)
  })

  it('starts each size early enough for the longest need', async () => {
    const { getWarmupDays, service } = setup()

    await service.run(
      createConfig(createStrategy(sma(120, '1d'), weeklyPivot, sma(48, '1h')))
    )

    expect(getWarmupDays()).toEqual({ '1h': 50 / 24, '1d': 122 })
  })

  it('has every value ready when the test starts', async () => {
    for (const target of [
      sma(120, '1d'),
      sma(30, '1w'),
      sma(200, '4h'),
      weeklyPivot,
      { ...weeklyPivot, period: 'month' } as ConditionTarget,
      { ...weeklyPivot, period: 'year' } as ConditionTarget
    ]) {
      const { service } = setup()
      const outcome = await service.run(createConfig(createStrategy(target)))

      expect(outcome.ok && outcome.result.lateConditions).toEqual([])
    }
  })

  it('goes back further for stocks, which trade fewer hours', async () => {
    const { getWarmupDays, service } = setup()

    await service.run(
      createConfig(createStrategy(sma(120, '1d')), {
        symbol: 'NVDAUSD',
        source: 'twelveData'
      })
    )

    expect(getWarmupDays()['1d']).toBeGreaterThan(122 * 1.4)
  })

  it('reports the progress of every size together', async () => {
    const { getCandles, service } = setup()
    const onProgress = vi.fn()

    getCandles.mockImplementation(async ({ from, timeframe, to }, options) => {
      options?.onProgress?.({ done: 1, isWaiting: timeframe === '1d' })

      return { ok: true, candles: flat(timeframe, from, to) }
    })
    await service.run(createConfig(createStrategy(sma(5, '1d'))), {
      onProgress
    })

    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { done: 0.5, isWaiting: false },
      { done: 1, isWaiting: true }
    ])
  })
})

describe('failures', () => {
  it('passes on why prices could not be loaded', async () => {
    const { getCandles, service } = setup()

    getCandles.mockResolvedValue({ ok: false, reason: 'missingKey' })

    expect(
      await service.run(createConfig(createStrategy(sma(5, '1d'))))
    ).toEqual({ ok: false, reason: 'missingKey' })
  })

  it('has no data when the prices end before the test', async () => {
    const { getCandles, service } = setup()

    getCandles.mockResolvedValue({
      ok: true,
      candles: flat('1h', FROM - DAY, FROM)
    })

    expect(
      await service.run(
        createConfig(createStrategy({ type: 'price', price: 1 }))
      )
    ).toEqual({ ok: false, reason: 'noData' })
  })

  it('loads nothing for a strategy with problems', async () => {
    const { getCandles, service } = setup()
    const outcome = await service.run(createConfig(createStrategy()))

    expect(outcome).toEqual({
      ok: false,
      reason: 'invalidStrategy',
      problems: [{ reason: 'noConditions', ruleId: 1 }]
    })
    expect(getCandles).not.toHaveBeenCalled()
  })
})

describe('problems', () => {
  const getReasons = (strategy: Strategy, timeframe: Timeframe = '1h') =>
    setup()
      .service.getProblems(strategy, timeframe)
      .map(({ reason }) => reason)
  const withRule = (changes: object): Strategy => {
    const strategy = createStrategy({ type: 'price', price: 1 })

    return {
      ...strategy,
      rules: [{ ...strategy.rules[0], ...changes } as Strategy['rules'][0]]
    }
  }

  it('accepts a valid strategy', () => {
    expect(getReasons(createStrategy(sma(120, '1d'), weeklyPivot))).toEqual([])
  })

  it('needs a way to buy', () => {
    expect(
      getReasons(
        withRule({ side: 'sell', size: { type: 'quantity', value: 1 } })
      )
    ).toEqual(['noBuyRule'])
  })

  it.each([
    [{ size: { type: 'amount', value: 0 } }, 'invalidNumber'],
    [{ size: { type: 'percentOfCash', value: 101 } }, 'invalidNumber'],
    [{ size: { type: 'amount', value: NaN } }, 'invalidNumber'],
    [{ repeat: { type: 'every', candles: 0 } }, 'invalidNumber'],
    [{ minOptional: 1 }, 'tooManyOptional']
  ])('refuses %j', (changes, reason) => {
    expect(getReasons(withRule(changes))).toEqual([reason])
  })

  it('refuses averages of smaller candles than the test', () => {
    expect(getReasons(createStrategy(sma(5, '1h')), '1d')).toEqual([
      'timeframeTooSmall'
    ])
    expect(getReasons(createStrategy(sma(5, '1d')), '1d')).toEqual([])
  })

  it('refuses a level the pivot type does not have', () => {
    expect(
      getReasons(
        createStrategy({ ...weeklyPivot, level: 'R5' } as ConditionTarget)
      )
    ).toEqual(['unknownLevel'])
  })

  it('refuses balances that are not positive', () => {
    const strategy = createStrategy({ type: 'price', price: 1 })

    expect(getReasons({ ...strategy, startingBalance: 0 })).toEqual([
      'invalidNumber'
    ])
    expect(getReasons({ ...strategy, maxInvested: -1 })).toEqual([
      'invalidNumber'
    ])
  })
})

describe('saved strategies', () => {
  const getState = () => backtestStore.getState()
  const getIds = () => getState().strategies.map(({ id }) => id)
  const getActive = () =>
    getState().strategies.find(({ id }) => id === getState().activeId)

  beforeEach(() => {
    backtestStore.setState(backtestStore.getInitialState(), true)
  })

  it('adds, copies and selects without touching the others', () => {
    const { service } = setup()

    service.addStrategy('averageCross')
    service.duplicateStrategy('Mine')

    expect(getIds()).toEqual([1, 2, 3])
    expect(getActive()).toMatchObject({ id: 3, name: 'Mine' })

    service.updateStrategy((strategy) => ({ ...strategy, startingBalance: 5 }))
    service.updateSaved({ slippageRate: 0.01 })
    service.selectStrategy(2)

    expect(getActive()).toMatchObject({
      name: '',
      slippageRate: 0.0005,
      strategy: { startingBalance: 10_000 }
    })
  })

  it('moves to a neighbour on delete, and never runs out', () => {
    const { service } = setup()

    service.addStrategy('averageCross')
    service.addStrategy('blank')
    service.selectStrategy(2)
    service.deleteStrategy()
    expect(getState().activeId).toBe(3)
    service.deleteStrategy()
    expect(getState().activeId).toBe(1)
    service.deleteStrategy()
    expect(getState().strategies).toHaveLength(1)
    expect(getActive()?.template).toBe('blank')
  })

  it('saves the strategies and past runs but not the results', () => {
    const { service } = setup()

    service.addStrategy('blank')

    expect(
      Object.keys(JSON.parse(saved.get('backtest-storage') ?? '').state)
    ).toEqual(['activeId', 'pastRuns', 'strategies'])
  })
})

describe('running the active strategy', () => {
  const getRun = () => backtestStore.getState().run

  beforeEach(() => {
    backtestStore.setState(backtestStore.getInitialState(), true)
  })

  it('keeps what it ran with next to the results', async () => {
    const { service } = setup()
    const { strategy } = backtestStore.getState().strategies[0]

    await service.start(0.001)

    expect(getRun()).toMatchObject({
      status: 'ready',
      config: { feeRate: 0.001, slippageRate: 0.0005 }
    })

    const run = getRun()

    expect(run.status === 'ready' && run.config.strategy).toBe(strategy)
  })

  it('fails without a valid period or prices', async () => {
    const { getCandles, getRequest, service } = setup()

    getRequest.mockReturnValueOnce(null)
    await service.start(0)
    expect(getRun()).toEqual({ status: 'failed', reason: 'invalidRange' })

    getCandles.mockResolvedValue({ ok: false, reason: 'dailyLimit' })
    await service.start(0)
    expect(getRun()).toEqual({ status: 'failed', reason: 'dailyLimit' })
  })

  it('drops a cancelled run, even when its prices arrive later', async () => {
    const { getCandles, service } = setup()
    const running = service.start(0)

    expect(getRun().status).toBe('running')
    service.cancel()
    expect(getCandles.mock.calls[0][1]?.signal?.aborted).toBe(true)
    await running
    expect(getRun()).toEqual({ status: 'idle' })
  })
})

describe('comparing runs', () => {
  const getPastRuns = () => backtestStore.getState().pastRuns

  beforeEach(() => {
    backtestStore.setState(backtestStore.getInitialState(), true)
  })

  it('runs every strategy on prices loaded once, with the results each has alone', async () => {
    const { getCandles, service } = setup()
    const step = TIMEFRAME_SECONDS['1h']

    // Prices that move, so a different start would show in exponential averages.
    getCandles.mockImplementation(async ({ from, timeframe, to }) => ({
      ok: true,
      candles: flat(timeframe, from, to).map((candle) => {
        const close = 100 + 20 * Math.sin(candle.time / step / 37)

        return { ...candle, open: close, high: close, low: close, close }
      })
    }))
    service.addStrategy('targetAndStop')
    service.addStrategy('trendDips')

    const { strategies } = backtestStore.getState()

    await service.startAll(0.001)

    expect(getCandles.mock.calls.map(([{ timeframe }]) => timeframe)).toEqual([
      '1h',
      '1d'
    ])
    expect(getPastRuns().map(({ template }) => template)).toEqual(
      strategies.map(({ template }) => template)
    )
    expect(getPastRuns().some(({ stats }) => stats.buys > 0)).toBe(true)

    for (const { config, stats } of getPastRuns()) {
      const alone = await service.run(config)

      expect(alone.ok && alone.result.stats).toEqual(stats)
    }

    expect(backtestStore.getState().run).toMatchObject({
      status: 'ready',
      config: { strategy: strategies[strategies.length - 1].strategy }
    })
  })

  it('leaves out strategies with problems', async () => {
    const { service } = setup()

    service.addStrategy('blank')
    service.updateStrategy((strategy) => ({ ...strategy, rules: [] }))
    await service.startAll(0)

    expect(getPastRuns()).toHaveLength(1)
    expect(backtestStore.getState().run).toEqual({ status: 'idle' })
  })

  it('replaces a run that is repeated and keeps one that changed', async () => {
    const { service } = setup()

    await service.start(0)
    await service.start(0)
    expect(getPastRuns()).toHaveLength(1)

    await service.start(0.001)
    expect(getPastRuns().map(({ config }) => config.feeRate)).toEqual([
      0.001, 0
    ])
  })

  it('opens the same strategy, or a copy once it has changed', async () => {
    const { service, updateSelection } = setup()
    const { activeId } = backtestStore.getState()

    await service.start(0)

    const [{ config, id }] = getPastRuns()

    service.addStrategy('blank')
    service.openPastRun(id, 'Copy')

    expect(backtestStore.getState().activeId).toBe(activeId)
    expect(updateSelection).toHaveBeenCalledWith({
      symbol: 'BTCUSD',
      source: 'binance',
      timeframe: '1h',
      from: '2025-01-01',
      to: '2025-01-31'
    })

    service.updateStrategy((strategy) => ({ ...strategy, startingBalance: 5 }))
    service.openPastRun(id, 'Copy')

    const { activeId: copyId, strategies } = backtestStore.getState()

    expect(strategies).toHaveLength(3)
    expect(strategies.find((item) => item.id === copyId)).toMatchObject({
      name: 'Copy',
      strategy: config.strategy
    })
  })

  it('keeps the newest thirty, and removes one or all', async () => {
    const { service } = setup()

    for (let index = 0; index < 32; index++) await service.start(index / 1000)

    expect(getPastRuns()).toHaveLength(30)
    expect(getPastRuns()[0].config.feeRate).toBe(0.031)
    expect(new Set(getPastRuns().map(({ id }) => id)).size).toBe(30)

    service.removePastRun(getPastRuns()[0].id)
    expect(getPastRuns()[0].config.feeRate).toBe(0.03)

    service.clearPastRuns()
    expect(getPastRuns()).toEqual([])
  })
})

describe('sharing', () => {
  it('adds the strategy from its own link, with its symbol and candle size', () => {
    const { service, updateSelection } = setup()

    backtestStore.setState(backtestStore.getInitialState(), true)

    const [original] = backtestStore.getState().strategies
    const link = new URL(service.getShareLink())

    expect(link.origin + link.pathname).toBe('https://example.test/Testnet/')

    const [path, query] = link.hash.split('?')
    const shared = service.readShared(
      new URLSearchParams(query).get('strategy') ?? ''
    )

    expect(path).toBe('#/backtest')
    if (!shared) throw new Error('The link should be readable')

    service.addShared(shared)

    const { activeId, strategies } = backtestStore.getState()

    expect(strategies).toEqual([original, { ...original, id: activeId }])
    expect(updateSelection).toHaveBeenCalledWith({
      symbol: 'NVDAUSD',
      timeframe: '4h'
    })
  })
})
