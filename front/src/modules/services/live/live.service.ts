import type {
  Candle,
  ILiveService,
  IMarketService,
  ITradingService,
  LiveHealth,
  LiveStrategy,
  SavedStrategy,
  StartLiveResult,
  SymbolId,
  Timeframe
} from '@/types'
import { mergeCandles, SYMBOLS, TIMEFRAME_SECONDS } from '@/utils'
import { createPortfolio, createRuleStates } from '../backtest/backtest.rules'
import { getWarmups, type PriceSeries } from '../backtest/backtest.series'
import { getNextId } from '../backtest/backtest.strategies'
import { getStrategyProblems } from '../backtest/backtest.validation'
import {
  advanceStrategy,
  getStepMs,
  type LiveBroker,
  recordTrade
} from './live.engine'
import { liveStore } from './live.store'

const PAGE_SIZE = 1000
// Gives the exchange a moment to finish the candle that just closed.
const CLOSE_DELAY_MS = 2_000
const NOT_READY_RETRY_MS = 3_000
const FAILED_RETRY_MS = 30_000

type Prices = Map<Timeframe, Candle[]>

const isRunning = ({ stopped }: LiveStrategy) => stopped === null

export default class LiveService implements ILiveService {
  private started = false
  // Until a trade tells the exchange's time there is only the computer's, and with
  // that one running ahead an open candle would pass for a finished one.
  private isClockSet = false
  private prices = new Map<number, Prices>()
  private nextChecks = new Map<number, number>()
  private checking = new Set<number>()

  constructor(
    private marketService: IMarketService,
    private tradingService: ITradingService
  ) {}

  // Driven by market data rather than a timer, because browsers slow timers down
  // while the tab is hidden.
  public start(): void {
    if (this.started) return

    this.started = true

    // A tab that waited behind another one holds a stale copy.
    void liveStore.persist.rehydrate()

    const checkDue = () => this.checkDue()

    this.marketService.subscribeMarketEvents({
      onOpen: () => {},
      onTrade: () => {
        this.isClockSet = true
        this.checkDue()
      },
      onBook: checkDue
    })
    // Their money and coins are gone with the old account.
    this.tradingService.subscribeReset(() => liveStore.getState().setRuns([]))
  }

  public getRuns(): LiveStrategy[] {
    return liveStore((state) => state.runs)
  }

  public getHealth(id: number): LiveHealth | undefined {
    return liveStore((state) => state.health[id])
  }

  // One for each symbol, so it's always clear whose coins are whose.
  public startStrategy(
    saved: SavedStrategy,
    symbol: SymbolId,
    timeframe: Timeframe
  ): StartLiveResult {
    const { name, slippageRate, strategy, template } = saved
    const { runs, setRuns } = liveStore.getState()
    const active = runs.filter(isRunning)

    if (getStrategyProblems(strategy, timeframe).length > 0) {
      return { ok: false, reason: 'invalidStrategy' }
    }

    if (active.some((run) => run.symbol === symbol)) {
      return { ok: false, reason: 'symbolBusy' }
    }

    if (!this.isClockSet || !this.tradingService.canTrade(symbol)) {
      return { ok: false, reason: 'marketUnavailable' }
    }

    const { quote } = SYMBOLS[symbol]
    const promised = active
      .filter((run) => SYMBOLS[run.symbol].quote === quote)
      .reduce((total, { portfolio }) => total + portfolio.cash, 0)
    const { spendable } = this.tradingService.readSpotFunds(symbol)

    if (strategy.startingBalance > spendable - promised) {
      return { ok: false, reason: 'insufficientFunds' }
    }

    const now = this.marketService.getMarketTime()
    const stepMs = getStepMs({ timeframe })
    // Never one used before, or prices still loading for a removed run could end up
    // in this one.
    const id = Math.max(getNextId(runs), Math.round(now))

    setRuns([
      ...runs,
      {
        id,
        name,
        template,
        symbol,
        timeframe,
        strategy,
        slippageRate,
        startedAt: now,
        // The candle open now is the first one it acts on.
        checkedUntil: Math.floor(now / stepMs) * stepMs,
        portfolio: createPortfolio(strategy.startingBalance),
        states: createRuleStates(strategy.rules),
        trades: [],
        tradeCount: 0,
        issue: null,
        stopped: null
      }
    ])

    return { ok: true }
  }

  public stopStrategy(id: number, isSelling: boolean): boolean {
    const run = this.find(id)

    if (!run || !isRunning(run)) return true

    const next = structuredClone(run)

    if (isSelling && !this.sellHolding(next)) return false

    const { averagePrice } = next.portfolio

    next.stopped = {
      time: this.marketService.getMarketTime(),
      price: this.getPrice(next.symbol) ?? averagePrice
    }
    this.save(next)
    this.forget(id)

    return true
  }

  public removeStrategy(id: number): void {
    const { runs, setRuns } = liveStore.getState()

    setRuns(runs.filter((run) => run.id !== id))
    this.forget(id)
  }

  private sellHolding(run: LiveStrategy): boolean {
    const { portfolio, symbol } = run
    const { sellable } = this.tradingService.readSpotFunds(symbol)
    const qty = Math.min(portfolio.qty, sellable)

    if (portfolio.qty === 0) return true

    const result = this.createBroker(symbol).tradeNow('sell', qty)

    if (!result.ok || !result.fill) return false

    recordTrade(run, {
      ruleId: 0,
      conditionIds: [],
      side: 'sell',
      time: result.fill.time,
      qty: result.fill.qty,
      price: result.fill.price,
      fee: result.fill.fee,
      isMissed: false
    })

    return true
  }

  private getPrice(symbol: SymbolId): number | undefined {
    return this.tradingService.getMarketFillPrice(
      symbol,
      'sell',
      10 ** -SYMBOLS[symbol].qtyDecimals
    )
  }

  private find(id: number): LiveStrategy | undefined {
    return liveStore.getState().runs.find((run) => run.id === id)
  }

  private save(next: LiveStrategy): void {
    const { runs, setRuns } = liveStore.getState()

    setRuns(runs.map((run) => (run.id === next.id ? next : run)))
  }

  private forget(id: number): void {
    this.prices.delete(id)
    this.nextChecks.delete(id)
  }

  private checkDue(): void {
    const { runs } = liveStore.getState()

    if (runs.length === 0 || !this.isClockSet) return

    const now = this.marketService.getMarketTime()

    for (const run of runs) {
      if (
        isRunning(run) &&
        !this.checking.has(run.id) &&
        now >= (this.nextChecks.get(run.id) ?? 0) &&
        this.tradingService.canTrade(run.symbol)
      ) {
        void this.check(run)
      }
    }
  }

  private async check({ id, ...started }: LiveStrategy): Promise<void> {
    const { setHealth } = liveStore.getState()

    this.checking.add(id)

    try {
      const series = await this.loadPrices({ id, ...started })
      const run = this.find(id)

      // Anything can have happened while the prices loaded. From here on nothing
      // waits, so nothing can come in between.
      if (
        !run ||
        !isRunning(run) ||
        !this.tradingService.canTrade(run.symbol)
      ) {
        return
      }

      const now = this.marketService.getMarketTime()
      const { missing, run: next } = advanceStrategy(
        run,
        series,
        now,
        this.createBroker(run.symbol)
      )
      const stepMs = getStepMs(run)
      const lastClose = Math.floor(now / stepMs) * stepMs

      if (next.checkedUntil !== run.checkedUntil) this.save(next)

      setHealth(id, { status: 'waiting', missing })
      this.nextChecks.set(
        id,
        next.checkedUntil < lastClose
          ? now + NOT_READY_RETRY_MS
          : lastClose + stepMs + CLOSE_DELAY_MS
      )
    } catch (error) {
      console.error(error)
      setHealth(id, {
        status: 'failed',
        missing: liveStore.getState().health[id]?.missing ?? []
      })
      this.nextChecks.set(
        id,
        this.marketService.getMarketTime() + FAILED_RETRY_MS
      )
    } finally {
      this.checking.delete(id)
    }
  }

  private createBroker(symbol: SymbolId): LiveBroker {
    return {
      getFunds: () => this.tradingService.readSpotFunds(symbol),
      getPrice: (side, qty) =>
        this.tradingService.getMarketFillPrice(symbol, side, qty),
      tradeNow: (side, qty) =>
        this.tradingService.placeOrder({
          symbol,
          side,
          qty,
          type: 'market',
          market: 'spot'
        }),
      tradePast: (side, qty, price, time) =>
        this.tradingService.fillPastSpot({ symbol, side, qty, price, time })
    }
  }

  // Everything the strategy needs the first time, and only what's new after that.
  // The candle still open comes along, for the price the one before it fills at.
  private async loadPrices(run: LiveStrategy): Promise<PriceSeries> {
    const { checkedUntil, id, strategy, symbol, timeframe } = run
    const known: Prices = this.prices.get(id) ?? new Map()
    const warmups = getWarmups([strategy], { source: 'binance', timeframe })
    const loaded = await Promise.all(
      [...warmups].map(async ([size, warmup]) => {
        const kept = known.get(size) ?? []
        const last = kept.at(-1)
        const added = await this.fetchCandles(
          symbol,
          size,
          last ? last.time * 1000 : checkedUntil - warmup
        )

        return [size, mergeCandles([kept, added])] as const
      })
    )
    const prices: Prices = new Map(loaded)
    const { [timeframe]: candles = [], ...larger } = Object.fromEntries(
      prices
    ) as Partial<Record<Timeframe, Candle[]>>

    this.prices.set(id, prices)

    return { timeframe, candles, larger }
  }

  private async fetchCandles(
    symbol: SymbolId,
    timeframe: Timeframe,
    from: number
  ): Promise<Candle[]> {
    const pages: Candle[][] = []
    let startTime = from

    for (;;) {
      const page = await this.marketService.getHistoryCandles(
        symbol,
        timeframe,
        { limit: PAGE_SIZE, startTime }
      )
      const last = page.at(-1)

      pages.push(page)

      if (!last || page.length < PAGE_SIZE) return mergeCandles(pages)

      startTime = (last.time + TIMEFRAME_SECONDS[timeframe]) * 1000
    }
  }
}
