import type {
  AccountSummary,
  Currency,
  DepositFundsResult,
  FeeRates,
  Fill,
  IMarketService,
  ITradingService,
  LedgerEntry,
  LiquidationNotice,
  MarketFeed,
  MarkPrices,
  Order,
  OrderDraft,
  OrderEvent,
  OrderPreview,
  OrderRequest,
  OrderSubmission,
  PastSpotTrade,
  PlaceOrderResult,
  Position,
  PositionView,
  PriceCrossing,
  ProcessedTimes,
  SetFeeRatesResult,
  SetLeverageResult,
  SimulationEvent,
  SimulationRun,
  SpotFunds,
  SpotHoldingView,
  SymbolId,
  Trade,
  TradeMarket,
  TradeSide,
  TradingAccount
} from '@/types'
import { CURRENCIES, getMidPrice, SYMBOLS } from '@/utils'
import {
  addDeposit,
  cancelOpenOrder,
  changeFeeRates,
  changeLeverage,
  changeTradeMode,
  createAccount,
  DEFAULT_FEE_RATES,
  dismissNotices,
  fillSpotAt,
  getAccountSummary,
  getBookFillPrice,
  getLiquidationPrice,
  getSpendable,
  getSpotHoldingView,
  getUnrealizedPnl,
  isSymbolExposed,
  liquidateIfBreached,
  matchRestingOrders,
  previewOrder,
  submitOrder
} from './trading.engine'
import { simulationStore } from './simulation.store'
import {
  replayTrades,
  runSimulation,
  type SymbolTrade
} from './trading.simulation'
import { tradingStore } from './trading.store'

const EMPTY_DRAFT: OrderDraft = {
  type: 'market',
  qty: '',
  price: '',
  stopLoss: '',
  takeProfit: '',
  isReduceOnly: false
}
const MINUTE_MS = 60_000
const PROCESSED_SAVE_INTERVAL_MS = 5_000
const SIMULATION_RETRY_MS = 30_000
const MIN_VISIBLE_GAP_MS = MINUTE_MS
const FEEDS = [...new Set(Object.values(SYMBOLS).map(({ feed }) => feed))]

export default class TradingService implements ITradingService {
  private started = false
  private hasUnreplayedGap = true
  private isAwaitingTrade = false
  private isSimulating = false
  private isSimulationQueued = false
  private bufferedTrades: SymbolTrade[] = []
  private balancesBeforeRun: TradingAccount['balances'] | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private resumeTimer: ReturnType<typeof setTimeout> | null = null
  private resetListeners = new Set<() => void>()
  private orderListeners = new Set<(event: OrderEvent) => void>()
  // Applied but not saved yet, because saving is throttled.
  private unsavedTimes: Partial<ProcessedTimes> = {}

  constructor(private marketService: IMarketService) {}

  // Runs on raw stream events rather than the store, so resting orders keep
  // filling while the tab is hidden and panels have stopped updating.
  public start(): void {
    if (this.started) return

    this.started = true

    // A tab that waited behind another one holds a stale copy of the account.
    void tradingStore.persist.rehydrate()

    this.marketService.subscribeMarketEvents({
      onOpen: () => {
        this.saveProcessedTimes()
        this.hasUnreplayedGap = true
        this.prepareSimulation()
      },
      onTrade: (symbol, trade) => {
        if (this.isFeedPaused(SYMBOLS[symbol].feed)) return

        if (this.hasUnreplayedGap) {
          this.holdTrade(symbol, trade)
          return
        }

        this.matchOrders(symbol, { low: trade.price, high: trade.price })
        this.recordProcessedTime(SYMBOLS[symbol].feed, trade.time)
      },
      onBook: (symbol, { bids, asks }) => {
        const bestBid = bids[0]?.price
        const bestAsk = asks[0]?.price

        if (
          this.hasUnreplayedGap ||
          this.isFeedPaused(SYMBOLS[symbol].feed) ||
          bestBid === undefined ||
          bestAsk === undefined
        ) {
          return
        }

        this.matchOrders(symbol, { low: bestAsk, high: bestBid })
        this.checkLiquidation(symbol, (bestBid + bestAsk) / 2)
      }
    })
  }

  public getSimulation(): SimulationRun | null {
    return simulationStore((state) => state.run)
  }

  public retrySimulation(): void {
    if (!this.isSimulating) this.prepareSimulation()
  }

  // Leaves out the feed that couldn't be loaded. Its orders and positions stay as
  // they are, and its missed time is replayed once it can be loaded.
  public continueWithoutBlocked(): void {
    const { pausedFeeds, run, setPausedFeeds } = simulationStore.getState()

    if (run?.status !== 'failed' || run.blockedSymbols.length === 0) return

    setPausedFeeds([
      ...new Set([
        ...pausedFeeds,
        ...run.blockedSymbols.map((symbol) => SYMBOLS[symbol].feed)
      ])
    ])
    this.scheduleResume()
    this.prepareSimulation()
  }

  public isPaused(symbol: SymbolId): boolean {
    const { feed } = SYMBOLS[symbol]
    const isFeedPaused = simulationStore(({ pausedFeeds }) =>
      pausedFeeds.includes(feed)
    )
    const isExposed = tradingStore(({ account }) =>
      this.isFeedExposed(account, feed)
    )

    return isFeedPaused && isExposed
  }

  public dismissSimulation(): void {
    this.balancesBeforeRun = null
    simulationStore.getState().setRun(null)
  }

  public getAccountSummary(currency: Currency): AccountSummary {
    const account = tradingStore((state) => state.account)

    return getAccountSummary(account, currency, this.getMarkPrices())
  }

  public getLedger(): LedgerEntry[] {
    return tradingStore((state) => state.account.ledger)
  }

  public depositFunds(currency: Currency, amount: number): DepositFundsResult {
    const { account, setAccount } = tradingStore.getState()
    const result = addDeposit(
      account,
      currency,
      amount,
      this.marketService.getMarketTime()
    )

    if (!result.ok) return result

    setAccount(result.account)

    return { ok: true, entry: result.entry }
  }

  public getPositions(): PositionView[] {
    const account = tradingStore((state) => state.account)
    const marks = this.getMarkPrices()

    return Object.values(account.positions).map((position) => ({
      ...position,
      markPrice: marks[position.symbol],
      unrealizedPnl: getUnrealizedPnl(position, marks[position.symbol]),
      liquidationPrice: getLiquidationPrice(account, position.symbol, marks)
    }))
  }

  public getSpendable(currency: Currency): number {
    const account = tradingStore((state) => state.account)

    return getSpendable(account, currency, this.getMarkPrices())
  }

  public getSpotHolding(symbol: SymbolId): SpotHoldingView {
    const account = tradingStore((state) => state.account)

    return getSpotHoldingView(account, symbol, this.getMarkPrices())
  }

  public getSpotHoldings(): SpotHoldingView[] {
    const account = tradingStore((state) => state.account)
    const marks = this.getMarkPrices()

    return this.marketService
      .getSymbols()
      .filter(({ id }) => account.spot[id] !== undefined)
      .map(({ id }) => getSpotHoldingView(account, id, marks))
  }

  // Everything held in spot that isn't set aside for an open sell, or the whole
  // position. Null when there is none.
  public readClosingRequest(
    symbol: SymbolId,
    market: TradeMarket
  ): OrderRequest | null {
    if (market === 'spot') {
      const { sellable } = this.readSpotFunds(symbol)

      return sellable > 0
        ? { symbol, side: 'sell', type: 'market', market, qty: sellable }
        : null
    }

    const position = tradingStore.getState().account.positions[symbol]

    return position
      ? {
          symbol,
          side: position.qty > 0 ? 'sell' : 'buy',
          type: 'market',
          market,
          qty: Math.abs(position.qty),
          // It may be gone by the time this is confirmed.
          isReduceOnly: true
        }
      : null
  }

  public getTradeMode(symbol: SymbolId): TradeMarket {
    return tradingStore((state) => state.account.tradeMode[symbol])
  }

  public setTradeMode(symbol: SymbolId, mode: TradeMarket): void {
    const { account, setAccount } = tradingStore.getState()

    setAccount(changeTradeMode(account, symbol, mode))
  }

  public getPosition(symbol: SymbolId): Position | undefined {
    return tradingStore((state) => state.account.positions[symbol])
  }

  // Selected from the account alone so the chart doesn't re-render on every tick.
  public getLiquidationPrice(symbol: SymbolId): number | undefined {
    return tradingStore((state) =>
      getLiquidationPrice(state.account, symbol, this.getLatestMarkPrices())
    )
  }

  public getLeverage(symbol: SymbolId): number {
    return tradingStore((state) => state.account.leverage[symbol])
  }

  public setLeverage(symbol: SymbolId, leverage: number): SetLeverageResult {
    const { account, setAccount } = tradingStore.getState()
    const result = changeLeverage(
      account,
      symbol,
      leverage,
      this.getLatestMarkPrices()
    )

    if (!result.ok) return result

    setAccount(result.account)

    return { ok: true }
  }

  public getFeeRates(symbol: SymbolId): FeeRates {
    return tradingStore((state) => state.account.feeRates[symbol])
  }

  public setFeeRates(symbol: SymbolId, rates: FeeRates): SetFeeRatesResult {
    const { account, setAccount } = tradingStore.getState()
    const result = changeFeeRates(account, symbol, rates)

    if (!result.ok) return result

    setAccount(result.account)

    return { ok: true }
  }

  public resetFeeRates(symbol: SymbolId): void {
    this.setFeeRates(symbol, DEFAULT_FEE_RATES)
  }

  public getLiquidationNotices(): LiquidationNotice[] {
    return tradingStore((state) => state.account.liquidationNotices)
  }

  public dismissLiquidationNotices(): void {
    const { account, setAccount } = tradingStore.getState()

    setAccount(dismissNotices(account))
  }

  public getOpenOrders(): Order[] {
    return tradingStore((state) => state.account.openOrders)
  }

  public getFills(): Fill[] {
    return tradingStore((state) => state.account.fills)
  }

  public getOrderDraft(symbol: SymbolId): OrderDraft {
    return tradingStore((state) => state.drafts[symbol] ?? EMPTY_DRAFT)
  }

  public updateOrderDraft(
    symbol: SymbolId,
    changes: Partial<OrderDraft>
  ): void {
    const { drafts, setDraft } = tradingStore.getState()

    setDraft(symbol, { ...(drafts[symbol] ?? EMPTY_DRAFT), ...changes })
  }

  // False until the time the page was closed has been replayed, so nothing new comes
  // before what is still missing.
  public canTrade(symbol: SymbolId): boolean {
    return (
      this.marketService.isLive(symbol) &&
      this.marketService.getLatestBook(symbol) !== undefined &&
      !this.hasUnreplayedGap &&
      !this.isFeedPaused(SYMBOLS[symbol].feed)
    )
  }

  public readSpotFunds(symbol: SymbolId): SpotFunds {
    const { account } = tradingStore.getState()
    const marks = this.getLatestMarkPrices()
    const { availableQty, qty } = getSpotHoldingView(account, symbol, marks)

    return {
      held: qty,
      sellable: availableQty,
      spendable: getSpendable(account, SYMBOLS[symbol].quote, marks),
      takerRate: account.feeRates[symbol].taker
    }
  }

  // What a market order of this size would fill at now.
  public getMarketFillPrice(
    symbol: SymbolId,
    side: TradeSide,
    qty: number
  ): number | undefined {
    const book = this.marketService.getLatestBook(symbol)

    return getBookFillPrice(
      (side === 'buy' ? book?.asks : book?.bids) ?? [],
      qty
    )
  }

  public fillPastSpot(trade: PastSpotTrade): PlaceOrderResult {
    if (!this.canTrade(trade.symbol)) {
      return { ok: false, reason: 'marketUnavailable' }
    }

    const { account, setAccount } = tradingStore.getState()
    const result = fillSpotAt(account, trade, this.getLatestMarkPrices())

    if (!result.ok) return result

    setAccount(result.account)

    // Not worth interrupting for when it's catching up on what was missed.
    if (
      result.fill &&
      this.marketService.getMarketTime() - trade.time < MINUTE_MS
    ) {
      this.announce({ kind: 'filled', fill: result.fill })
    }

    return { ok: true, fill: result.fill }
  }

  public subscribeReset(listener: () => void): () => void {
    this.resetListeners.add(listener)

    return () => {
      this.resetListeners.delete(listener)
    }
  }

  public getAccount(): TradingAccount {
    return tradingStore((state) => state.account)
  }

  public readAccount(): TradingAccount {
    return tradingStore.getState().account
  }

  public subscribeAccount(
    listener: (account: TradingAccount) => void
  ): () => void {
    return tradingStore.subscribe(({ account }, previous) => {
      if (account !== previous.account) listener(account)
    })
  }

  public subscribeOrders(listener: (event: OrderEvent) => void): () => void {
    this.orderListeners.add(listener)

    return () => {
      this.orderListeners.delete(listener)
    }
  }

  // Follows the account and prices, for as long as it's on screen.
  public getOrderPreview(request: OrderRequest): OrderPreview {
    tradingStore((state) => state.account)
    this.getMarkPrices()

    return this.readOrderPreview(request)
  }

  public readOrderPreview(request: OrderRequest): OrderPreview {
    if (!this.canTrade(request.symbol)) {
      return { ok: false, reason: 'marketUnavailable' }
    }

    return previewOrder(
      tradingStore.getState().account,
      this.createSubmission(request)
    )
  }

  public placeOrder(request: OrderRequest): PlaceOrderResult {
    if (!this.canTrade(request.symbol)) {
      return { ok: false, reason: 'marketUnavailable' }
    }

    const { account, setAccount } = tradingStore.getState()
    const result = submitOrder(account, this.createSubmission(request))

    if (!result.ok) return result

    setAccount(result.account)

    if (result.fill) this.announce({ kind: 'filled', fill: result.fill })
    if (result.order) this.announce({ kind: 'placed', order: result.order })

    return { ok: true, fill: result.fill, order: result.order }
  }

  public cancelOrder(orderId: number): void {
    const { account, setAccount } = tradingStore.getState()

    setAccount(cancelOpenOrder(account, orderId))
  }

  // Fee rates are a preference rather than account state, so a reset keeps them.
  public resetAccount(): void {
    const { account, setAccount } = tradingStore.getState()

    setAccount({
      ...createAccount(this.marketService.getMarketTime()),
      feeRates: account.feeRates
    })
    this.resetListeners.forEach((listener) => listener())
  }

  private createSubmission(request: OrderRequest): OrderSubmission {
    return {
      request,
      book: this.marketService.getLatestBook(request.symbol),
      marks: this.getLatestMarkPrices(),
      time: this.marketService.getMarketTime()
    }
  }

  private announce(event: OrderEvent): void {
    this.orderListeners.forEach((listener) => listener(event))
  }

  // Trading stays paused from here until the gap is replayed, or two paths could
  // fill the same orders out of order. With nothing open there's nothing to replay.
  private prepareSimulation(): void {
    if (this.isSimulating) {
      this.isSimulationQueued = true
      return
    }

    if (this.retryTimer) clearTimeout(this.retryTimer)

    this.retryTimer = null

    const { run, setRun } = simulationStore.getState()
    const starts = Object.values(this.getSimulationStarts())

    if (starts.length === 0) {
      this.hasUnreplayedGap = false
      this.closeUnfinishedRun()
      return
    }

    this.isAwaitingTrade = true
    setRun({
      status: 'running',
      isVisible: run?.isVisible ?? false,
      checkedUpTo: Math.min(...starts),
      events: run?.events ?? [],
      balances: [],
      blockedSymbols: []
    })
  }

  // Nothing is left to replay after a failure, but earlier rows are still worth
  // showing.
  private closeUnfinishedRun(): void {
    const { run } = simulationStore.getState()

    if (!run || run.status === 'done') return

    this.isAwaitingTrade = false

    if (run.events.length > 0) {
      this.finishSimulation(run.events, tradingStore.getState().account)
    } else {
      this.dismissSimulation()
    }
  }

  // The first live trade marks where history ends and the stream takes over, in the
  // exchange's own time, so nothing falls between them even if the clock has drifted.
  private holdTrade(symbol: SymbolId, trade: Trade): void {
    if (this.isSimulating) {
      this.bufferedTrades.push({ symbol, trade })
    } else if (this.isAwaitingTrade) {
      this.isAwaitingTrade = false
      this.bufferedTrades = [{ symbol, trade }]
      void this.simulateGap(trade.time)
    }
  }

  private async simulateGap(end: number): Promise<void> {
    this.isSimulating = true

    const { account, setAccount, setProcessedAt } = tradingStore.getState()
    const starts = this.getSimulationStarts()
    const start = Math.min(end, ...Object.values(starts))
    const feeds = FEEDS.filter((feed) => !this.isFeedPaused(feed))
    const kept = simulationStore.getState().run?.events ?? []
    const marks = this.getLatestMarkPrices()
    let events: SimulationEvent[] = kept
    let failedFeed: MarketFeed | undefined

    const read = async <T>(symbol: SymbolId, request: Promise<T>) => {
      try {
        return await request
      } catch (error) {
        failedFeed = SYMBOLS[symbol].feed
        throw error
      }
    }

    this.balancesBeforeRun ??= account.balances
    this.updateRun({
      isVisible:
        end - start >= MIN_VISIBLE_GAP_MS ||
        simulationStore.getState().run?.isVisible === true
    })

    try {
      const simulated = await runSimulation({
        account,
        starts,
        end,
        // Prices are taken from the history as it's replayed, not from now.
        marks: {},
        source: {
          getHistoryCandles: (symbol, interval, options) =>
            read(
              symbol,
              this.marketService.getHistoryCandles(symbol, interval, options)
            ),
          getHistoryTrades: (symbol, options) =>
            read(symbol, this.marketService.getHistoryTrades(symbol, options))
        },
        onProgress: (checkedUpTo) => this.updateRun({ checkedUpTo }),
        onEvent: (event) => {
          events = [...events, event]
          this.updateRun({ events })
        }
      })
      const live = replayTrades(simulated, this.bufferedTrades, {}, marks)

      setAccount(live.account)
      setProcessedAt(
        Object.fromEntries(
          feeds.map((feed) => [
            feed,
            Math.max(
              end,
              ...this.bufferedTrades
                .filter(({ symbol }) => SYMBOLS[symbol].feed === feed)
                .map(({ trade }) => trade.time)
            )
          ])
        )
      )
      this.finishSimulation([...events, ...live.events], live.account)
    } catch (error) {
      console.error(error)
      this.isSimulating = false
      this.isSimulationQueued = false
      this.updateRun({
        status: 'failed',
        isVisible: true,
        events: kept,
        // Only worth offering while another feed is left to trade on.
        blockedSymbols:
          failedFeed && feeds.length > 1
            ? this.getExposedSymbols(account, failedFeed)
            : []
      })
      this.retryTimer = setTimeout(
        () => this.prepareSimulation(),
        SIMULATION_RETRY_MS
      )
    }
  }

  private finishSimulation(
    events: SimulationEvent[],
    account: TradingAccount
  ): void {
    const { run, setRun } = simulationStore.getState()

    this.isSimulating = false
    this.bufferedTrades = []

    if (this.isSimulationQueued) {
      this.isSimulationQueued = false
      this.updateRun({ events })
      this.prepareSimulation()
      return
    }

    this.hasUnreplayedGap = false

    if (events.length === 0 && !run?.isVisible) {
      this.dismissSimulation()
      return
    }

    const before = this.balancesBeforeRun ?? account.balances

    setRun({
      status: 'done',
      isVisible: true,
      checkedUpTo: run?.checkedUpTo ?? 0,
      events,
      balances: CURRENCIES.filter(
        (currency) => before[currency] !== account.balances[currency]
      ).map((currency) => ({
        currency,
        before: before[currency],
        after: account.balances[currency]
      })),
      blockedSymbols: FEEDS.filter((feed) => this.isFeedPaused(feed)).flatMap(
        (feed) => this.getExposedSymbols(account, feed)
      )
    })
  }

  private updateRun(changes: Partial<SimulationRun>): void {
    const { run, setRun } = simulationStore.getState()

    if (run) setRun({ ...run, ...changes })
  }

  // Where the missed time of each symbol with something open begins.
  private getSimulationStarts(): Partial<Record<SymbolId, number>> {
    const { account, processedAt } = tradingStore.getState()
    const starts: Partial<Record<SymbolId, number>> = {}

    for (const feed of FEEDS) {
      if (this.isFeedPaused(feed)) continue

      for (const symbol of this.getExposedSymbols(account, feed)) {
        starts[symbol] = Math.max(
          processedAt[feed],
          Math.min(
            account.positions[symbol]?.updatedAt ?? Infinity,
            ...account.openOrders
              .filter((order) => order.symbol === symbol)
              .map((order) => order.createdAt)
          )
        )
      }
    }

    return starts
  }

  private getExposedSymbols(
    account: TradingAccount,
    feed: MarketFeed
  ): SymbolId[] {
    return Object.values(SYMBOLS)
      .filter(
        (config) => config.feed === feed && isSymbolExposed(account, config.id)
      )
      .map(({ id }) => id)
  }

  private isFeedExposed(account: TradingAccount, feed: MarketFeed): boolean {
    return this.getExposedSymbols(account, feed).length > 0
  }

  // With nothing left open on it there's nothing to replay, so the pause ends.
  private isFeedPaused(feed: MarketFeed): boolean {
    const { pausedFeeds, setPausedFeeds } = simulationStore.getState()

    if (!pausedFeeds.includes(feed)) return false
    if (this.isFeedExposed(tradingStore.getState().account, feed)) return true

    setPausedFeeds(pausedFeeds.filter((paused) => paused !== feed))

    return false
  }

  private scheduleResume(): void {
    if (this.resumeTimer) clearTimeout(this.resumeTimer)

    this.resumeTimer = setTimeout(
      () => void this.resumePausedFeeds(),
      SIMULATION_RETRY_MS
    )
  }

  // Asks for a single candle first, so trading on the other feed isn't interrupted
  // by a replay that would fail again.
  private async resumePausedFeeds(): Promise<void> {
    const { account } = tradingStore.getState()

    for (const feed of FEEDS.filter((name) => this.isFeedPaused(name))) {
      const [symbol] = this.getExposedSymbols(account, feed)

      try {
        await this.marketService.getHistoryCandles(symbol, '1m', { limit: 1 })
      } catch {
        continue
      }

      const { pausedFeeds, setPausedFeeds } = simulationStore.getState()

      this.saveProcessedTimes()
      setPausedFeeds(pausedFeeds.filter((paused) => paused !== feed))
      this.hasUnreplayedGap = true
      this.prepareSimulation()
    }

    if (simulationStore.getState().pausedFeeds.length > 0) this.scheduleResume()
  }

  // Held back until a gap is replayed, so a reload during or after a failed
  // catch-up still replays it. Only needed while orders can fill or positions can
  // be liquidated, and throttled because every write serializes the whole account
  // to localStorage.
  private recordProcessedTime(feed: MarketFeed, time: number): void {
    if (this.hasUnreplayedGap) return

    const { account, processedAt } = tradingStore.getState()

    if (!this.isFeedExposed(account, feed)) return

    this.unsavedTimes[feed] = time

    if (time - processedAt[feed] >= PROCESSED_SAVE_INTERVAL_MS) {
      this.saveProcessedTimes()
    }
  }

  // Also called when a gap begins, so a feed that never dropped isn't replayed over
  // time it already handled live.
  private saveProcessedTimes(): void {
    if (Object.keys(this.unsavedTimes).length === 0) return

    tradingStore.getState().setProcessedAt(this.unsavedTimes)
    this.unsavedTimes = {}
  }

  private checkLiquidation(symbol: SymbolId, markPrice: number): void {
    const { account, setAccount } = tradingStore.getState()

    if (!account.positions[symbol]) return

    const next = liquidateIfBreached(
      account,
      symbol,
      markPrice,
      this.getLatestMarkPrices(),
      this.marketService.getMarketTime()
    )

    if (next !== account) setAccount(next)
  }

  private matchOrders(symbol: SymbolId, crossing: PriceCrossing): void {
    const { account, setAccount } = tradingStore.getState()
    const next = matchRestingOrders(
      account,
      symbol,
      crossing,
      this.marketService.getMarketTime(),
      this.marketService.getLatestBook(symbol)
    )

    if (next === account) return

    setAccount(next)
    // Newest first in the account.
    next.fills
      .filter(({ id }) => id >= account.nextId)
      .reverse()
      .forEach((fill) => this.announce({ kind: 'filled', fill }))
  }

  private getMarkPrices(): MarkPrices {
    const marks: MarkPrices = {}

    for (const { id } of this.marketService.getSymbols()) {
      marks[id] = this.marketService.getMarkPrice(id)
    }

    return marks
  }

  private getLatestMarkPrices(): MarkPrices {
    const marks: MarkPrices = {}

    for (const { id } of this.marketService.getSymbols()) {
      marks[id] = getMidPrice(this.marketService.getLatestBook(id))
    }

    return marks
  }
}
