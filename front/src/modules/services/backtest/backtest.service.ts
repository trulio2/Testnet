import type {
  BacktestConfig,
  BacktestOutcome,
  BacktestRun,
  BacktestState,
  Candle,
  HistoryLoadOptions,
  IBacktestService,
  IHistoryService,
  SavedStrategy,
  Strategy,
  StrategyProblem,
  StrategyTemplate,
  Timeframe
} from '@/types'
import { SYMBOLS, TIMEFRAME_SECONDS } from '@/utils'
import { runBacktest } from './backtest.engine'
import { getSourceTimeframe, getWarmupMs } from './backtest.series'
import { backtestStore } from './backtest.store'
import { createSavedStrategy, getNextId } from './backtest.strategies'
import { getStrategyProblems } from './backtest.validation'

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

  public async start(feeRate: number): Promise<void> {
    this.cancel()

    const state = backtestStore.getState()
    const { setRun } = state
    const { slippageRate, strategy } = findActive(state)
    const request = this.historyService.getRequest()

    if (!request) {
      setRun({ status: 'failed', reason: 'invalidRange' })
      return
    }

    const config = { request, strategy, feeRate, slippageRate }
    const controller = new AbortController()

    this.currentRun = controller
    setRun({ status: 'running', progress: { done: 0, isWaiting: false } })

    const outcome = await this.run(config, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (!controller.signal.aborted) setRun({ status: 'running', progress })
      }
    })

    if (controller.signal.aborted) return

    this.currentRun = null

    if (outcome.ok) {
      setRun({ status: 'ready', config, result: outcome.result })
    } else {
      // The page lists the strategy's problems itself, next to each one.
      setRun(
        outcome.reason === 'invalidStrategy'
          ? { status: 'idle' }
          : { status: 'failed', reason: outcome.reason }
      )
    }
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
    { feeRate, request, slippageRate, strategy }: BacktestConfig,
    { onProgress, signal }: HistoryLoadOptions = {}
  ): Promise<BacktestOutcome> {
    const { symbol, timeframe } = request
    const problems = this.getProblems(strategy, timeframe)

    if (problems.length > 0) {
      return { ok: false, reason: 'invalidStrategy', problems }
    }

    const warmups = this.getWarmups(strategy, request)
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

    const start = request.from / 1000

    // What was found may all be from before the test.
    if (!candles.some(({ time }) => time >= start)) {
      return { ok: false, reason: 'noData' }
    }

    return {
      ok: true,
      result: runBacktest({
        feeRate,
        slippageRate,
        series: { timeframe, candles, larger },
        start,
        strategy,
        market: SYMBOLS[symbol]
      })
    }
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
    { rules }: Strategy,
    { source, timeframe }: BacktestConfig['request']
  ): Map<Timeframe, number> {
    // One candle before the first, to tell whether that one crossed something.
    const warmups = new Map([[timeframe, TIMEFRAME_SECONDS[timeframe] * 1000]])

    for (const { target } of rules.flatMap((rule) => rule.conditions)) {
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
