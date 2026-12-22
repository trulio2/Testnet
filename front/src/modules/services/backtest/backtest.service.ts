import type {
  BacktestConfig,
  BacktestOutcome,
  BacktestResult,
  BacktestRun,
  BacktestState,
  Candle,
  HistoryFailure,
  HistoryLoadOptions,
  HistoryRequest,
  IBacktestService,
  IHistoryService,
  PastRun,
  SavedStrategy,
  SharedStrategy,
  Strategy,
  StrategyProblem,
  StrategyTemplate,
  Timeframe
} from '@/types'
import { SYMBOLS, TIMEFRAME_SECONDS, toIsoDate } from '@/utils'
import { runBacktest } from './backtest.engine'
import {
  getSourceTimeframe,
  getWarmupMs,
  type PriceSeries
} from './backtest.series'
import { decodeStrategy, encodeStrategy, SHARE_PARAM } from './backtest.sharing'
import { backtestStore } from './backtest.store'
import { createSavedStrategy, getNextId } from './backtest.strategies'
import { getStrategyProblems } from './backtest.validation'

const MAX_PAST_RUNS = 30

type LoadedPrices =
  { ok: true; series: PriceSeries } | { ok: false; reason: HistoryFailure }

const findActive = ({ activeId, strategies }: BacktestState): SavedStrategy =>
  strategies.find(({ id }) => id === activeId) ?? strategies[0]

export default class BacktestService implements IBacktestService {
  private currentRun: AbortController | null = null

  constructor(private historyService: IHistoryService) {}

  public getStrategies(): SavedStrategy[] {
    return backtestStore((state) => state.strategies)
  }

  public getActiveStrategy(): SavedStrategy {
    return backtestStore(findActive)
  }

  public selectStrategy(id: number): void {
    const { setStrategies, strategies } = backtestStore.getState()

    setStrategies(strategies, id)
  }

  public addStrategy(template: StrategyTemplate): void {
    this.append((id) => createSavedStrategy(id, template))
  }

  public duplicateStrategy(name: string): void {
    const active = findActive(backtestStore.getState())

    this.append((id) => ({ ...active, id, name }))
  }

  // There is always one to work on.
  public deleteStrategy(): void {
    const { activeId, setStrategies, strategies } = backtestStore.getState()
    const index = strategies.findIndex(({ id }) => id === activeId)
    const rest = strategies.filter(({ id }) => id !== activeId)
    const next = rest.length > 0 ? rest : [createSavedStrategy(1, 'blank')]

    setStrategies(next, next[Math.min(index, next.length - 1)].id)
  }

  public updateSaved(
    changes: Partial<Pick<SavedStrategy, 'name' | 'slippageRate'>>
  ): void {
    this.changeActive((active) => ({ ...active, ...changes }))
  }

  public updateStrategy(change: (strategy: Strategy) => Strategy): void {
    this.changeActive((active) => ({
      ...active,
      strategy: change(active.strategy)
    }))
  }

  public getRun(): BacktestRun {
    return backtestStore((state) => state.run)
  }

  public start(feeRate: number): Promise<void> {
    return this.test([findActive(backtestStore.getState())], feeRate)
  }

  public startAll(feeRate: number): Promise<void> {
    return this.test(backtestStore.getState().strategies, feeRate)
  }

  public getPastRuns(): PastRun[] {
    return backtestStore((state) => state.pastRuns)
  }

  public openPastRun(id: number, copyName: string): void {
    const { pastRuns, setStrategies, strategies } = backtestStore.getState()
    const run = pastRuns.find((item) => item.id === id)

    if (!run) return

    const { request, slippageRate, strategy } = run.config
    const tested = JSON.stringify([slippageRate, strategy])
    const same = strategies.find(
      (saved) => JSON.stringify([saved.slippageRate, saved.strategy]) === tested
    )

    if (same) {
      setStrategies(strategies, same.id)
    } else {
      this.append((nextId) => ({
        id: nextId,
        name: copyName,
        template: run.template,
        slippageRate,
        strategy
      }))
    }

    this.historyService.updateSelection({
      symbol: request.symbol,
      source: request.source,
      timeframe: request.timeframe,
      from: toIsoDate(request.from),
      // The end isn't included, so midnight belongs to the day before.
      to: toIsoDate(request.to - 1)
    })
  }

  public removePastRun(id: number): void {
    const { pastRuns, setPastRuns } = backtestStore.getState()

    setPastRuns(pastRuns.filter((run) => run.id !== id))
  }

  public clearPastRuns(): void {
    backtestStore.getState().setPastRuns([])
  }

  public getShareLink(): string {
    const { name, slippageRate, strategy, template } = findActive(
      backtestStore.getState()
    )
    const { symbol, timeframe } = this.historyService.readSelection()
    const text = encodeStrategy({
      name,
      template,
      slippageRate,
      strategy,
      symbol,
      timeframe
    })

    return `${window.location.origin}${window.location.pathname}#/backtest?${SHARE_PARAM}=${text}`
  }

  public readShared(text: string): SharedStrategy | null {
    return decodeStrategy(text)
  }

  public addShared({ symbol, timeframe, ...shared }: SharedStrategy): void {
    this.append((id) => ({ ...shared, id }))
    this.historyService.updateSelection({ symbol, timeframe })
  }

  public cancel(): void {
    const { run, setRun } = backtestStore.getState()

    this.currentRun?.abort()
    this.currentRun = null

    if (run.status === 'running') setRun({ status: 'idle' })
  }

  public getProblems(
    strategy: Strategy,
    timeframe: Timeframe
  ): StrategyProblem[] {
    return getStrategyProblems(strategy, timeframe)
  }

  public async run(
    config: BacktestConfig,
    { onProgress, signal }: HistoryLoadOptions = {}
  ): Promise<BacktestOutcome> {
    const { request, strategy } = config
    const problems = this.getProblems(strategy, request.timeframe)

    if (problems.length > 0) {
      return { ok: false, reason: 'invalidStrategy', problems }
    }

    const prices = await this.loadPrices([strategy], request, {
      onProgress,
      signal
    })

    return prices.ok
      ? { ok: true, result: this.runOn(prices.series, config) }
      : prices
  }

  // Strategies with problems are left out: the page lists those itself.
  private async test(
    candidates: SavedStrategy[],
    feeRate: number
  ): Promise<void> {
    this.cancel()

    const { activeId, setRun } = backtestStore.getState()
    const request = this.historyService.getRequest()

    if (!request) {
      setRun({ status: 'failed', reason: 'invalidRange' })
      return
    }

    const tested = candidates.filter(
      ({ strategy }) =>
        this.getProblems(strategy, request.timeframe).length === 0
    )

    if (tested.length === 0) {
      setRun({ status: 'idle' })
      return
    }

    const controller = new AbortController()

    this.currentRun = controller
    setRun({ status: 'running', progress: { done: 0, isWaiting: false } })

    const prices = await this.loadPrices(
      tested.map(({ strategy }) => strategy),
      request,
      {
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) {
            setRun({ status: 'running', progress })
          }
        }
      }
    )

    if (controller.signal.aborted) return

    this.currentRun = null

    if (!prices.ok) {
      setRun({ status: 'failed', reason: prices.reason })
      return
    }

    let activeRun: BacktestRun = { status: 'idle' }

    const finished = tested.map((saved) => {
      const { id, name, slippageRate, strategy, template } = saved
      const config = { request, strategy, feeRate, slippageRate }
      const result = this.runOn(prices.series, config)

      if (id === activeId) activeRun = { status: 'ready', config, result }

      return {
        name,
        template,
        config,
        start: result.candles[0].time,
        end: result.candles[result.candles.length - 1].time,
        stats: result.stats
      }
    })

    this.keepRuns(finished)
    setRun(activeRun)
  }

  // Running the same thing again replaces what it gave before.
  private keepRuns(finished: Omit<PastRun, 'id'>[]): void {
    const { pastRuns, setPastRuns } = backtestStore.getState()
    const getKey = ({ config, name }: Omit<PastRun, 'id'>) =>
      JSON.stringify([
        name,
        {
          ...config,
          // Today isn't over, so its end keeps moving.
          request: { ...config.request, to: toIsoDate(config.request.to - 1) }
        }
      ])
    const nextId = getNextId(pastRuns)
    const added = finished.map((run, index) => ({ ...run, id: nextId + index }))
    const keys = new Set(added.map(getKey))

    setPastRuns(
      [...added, ...pastRuns.filter((run) => !keys.has(getKey(run)))].slice(
        0,
        MAX_PAST_RUNS
      )
    )
  }

  private runOn(
    series: PriceSeries,
    { feeRate, request, slippageRate, strategy }: BacktestConfig
  ): BacktestResult {
    return runBacktest({
      feeRate,
      slippageRate,
      series: this.trimPrices(series, strategy, request),
      start: request.from / 1000,
      strategy,
      market: SYMBOLS[request.symbol]
    })
  }

  // Only what the strategy would load by itself. Exponential averages depend a little
  // on where they start, so it would do differently next to others that need more.
  private trimPrices(
    { candles, larger, timeframe }: PriceSeries,
    strategy: Strategy,
    request: HistoryRequest
  ): PriceSeries {
    const trimmed: PriceSeries = { timeframe, candles, larger: {} }

    for (const [size, warmup] of this.getWarmups([strategy], request)) {
      const from = (request.from - warmup) / 1000
      const own = (size === timeframe ? candles : (larger[size] ?? [])).filter(
        ({ time }) => time >= from
      )

      if (size === timeframe) trimmed.candles = own
      else trimmed.larger[size] = own
    }

    return trimmed
  }

  // Everything these strategies need, loaded once.
  private async loadPrices(
    strategies: Strategy[],
    request: HistoryRequest,
    { onProgress, signal }: HistoryLoadOptions
  ): Promise<LoadedPrices> {
    const { timeframe } = request
    const warmups = this.getWarmups(strategies, request)
    const done = new Map<Timeframe, number>()
    const waiting = new Set<Timeframe>()
    const results = await Promise.all(
      [...warmups].map(async ([size, warmup]) => {
        const result = await this.historyService.getCandles(
          { ...request, timeframe: size, from: request.from - warmup },
          {
            signal,
            onProgress: (progress) => {
              done.set(size, progress.done)

              if (progress.isWaiting) waiting.add(size)
              else waiting.delete(size)

              onProgress?.({
                done:
                  [...done.values()].reduce((sum, value) => sum + value, 0) /
                  warmups.size,
                isWaiting: waiting.size > 0
              })
            }
          }
        )

        return { size, result }
      })
    )
    const larger: Partial<Record<Timeframe, Candle[]>> = {}
    let candles: Candle[] = []

    for (const { result, size } of results) {
      if (!result.ok) return { ok: false, reason: result.reason }
      if (size === timeframe) candles = result.candles
      else larger[size] = result.candles
    }

    // What was found may all be from before the test.
    if (!candles.some(({ time }) => time * 1000 >= request.from)) {
      return { ok: false, reason: 'noData' }
    }

    return { ok: true, series: { timeframe, candles, larger } }
  }

  private append(create: (id: number) => SavedStrategy): void {
    const { setStrategies, strategies } = backtestStore.getState()
    const added = create(getNextId(strategies))

    setStrategies([...strategies, added], added.id)
  }

  private changeActive(change: (active: SavedStrategy) => SavedStrategy): void {
    const state = backtestStore.getState()
    const active = findActive(state)

    state.setStrategies(
      state.strategies.map((saved) =>
        saved === active ? change(saved) : saved
      ),
      active.id
    )
  }

  // The candle sizes to load, and how long before the test each has to start.
  private getWarmups(
    strategies: Strategy[],
    { source, timeframe }: HistoryRequest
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
}
