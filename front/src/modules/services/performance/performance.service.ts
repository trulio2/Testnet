import type {
  Candle,
  IMarketService,
  IPerformanceService,
  ITradingService,
  Journal,
  PerformancePrices,
  SymbolId,
  TradingAccount
} from '@/types'
import { mergeCandles, TIMEFRAME_SECONDS } from '@/utils'
import { loadCandlesSince } from '../market/market.pages'
import {
  getChartTimeframe,
  getTradedSymbols,
  seedJournal,
  updateJournal
} from './performance.engine'
import { journalStore, performancePricesStore } from './performance.store'

export default class PerformanceService implements IPerformanceService {
  private started = false
  private currentLoad = 0
  // What the loaded prices are for. They're added to while it stays the same.
  private loadedKey = ''

  constructor(
    private marketService: IMarketService,
    private tradingService: ITradingService
  ) {}

  public start(): void {
    if (this.started) return

    this.started = true

    // A tab that waited behind another one holds a stale copy.
    void journalStore.persist.rehydrate()
    this.record(this.tradingService.readAccount())
    this.tradingService.subscribeAccount((account) => this.record(account))
    this.tradingService.subscribeReset(() =>
      journalStore
        .getState()
        .setJournal(seedJournal(this.tradingService.readAccount()))
    )
  }

  public getJournal(): Journal {
    return journalStore((state) => state.journal)
  }

  public getPrices(): PerformancePrices {
    return performancePricesStore((state) => state.prices)
  }

  // Everything since the journal starts the first time, and only what's new after.
  public async loadPrices(): Promise<void> {
    const load = ++this.currentLoad
    const { prices, setPrices } = performancePricesStore.getState()
    const { journal } = journalStore.getState()
    const { startedAt } = journal
    const loadedAt = this.marketService.getMarketTime()
    const timeframe = getChartTimeframe(startedAt, loadedAt)
    const stepMs = TIMEFRAME_SECONDS[timeframe] * 1000
    const from = Math.floor(startedAt / stepMs) * stepMs
    const key = `${timeframe}:${from}`
    const known = key === this.loadedKey ? prices.candles : {}

    try {
      const loaded = await Promise.all(
        getTradedSymbols(this.tradingService.readAccount(), journal).map(
          async (symbol): Promise<[SymbolId, Candle[]]> => {
            const kept = known[symbol] ?? []
            const last = kept.at(-1)
            const added = await loadCandlesSince(
              this.marketService,
              symbol,
              timeframe,
              last ? last.time * 1000 : from
            )

            return [symbol, mergeCandles([kept, added])]
          }
        )
      )

      if (load !== this.currentLoad) return

      this.loadedKey = key
      setPrices({
        status: 'ready',
        timeframe,
        loadedAt,
        candles: Object.fromEntries(loaded)
      })
    } catch (error) {
      if (load !== this.currentLoad) return

      console.error(error)
      setPrices({ status: 'failed' })
    }
  }

  private record(account: TradingAccount): void {
    const { journal, setJournal } = journalStore.getState()
    const next = updateJournal(journal, account)

    if (next !== journal) setJournal(next)
  }
}
