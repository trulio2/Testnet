import type {
  Candle,
  HistoryLoad,
  HistoryLoadOptions,
  HistoryRequest,
  HistoryResult,
  HistorySelection,
  HistorySource,
  IHistoryRepository,
  IHistoryService,
  IMarketService,
  SymbolId
} from '@/types'
import {
  getLastYears,
  HISTORY_PAGE_SIZE,
  MAX_HISTORY_CANDLES,
  mergeCandles,
  parseDateRange,
  SYMBOLS,
  TIMEFRAME_SECONDS
} from '@/utils'
import HistoryError from './history.error'
import { historyStore } from './history.store'

const BINANCE_PAGE_SIZE = 1000
const BINANCE_PARALLEL_REQUESTS = 4
const MAX_CACHED_RANGES = 8
const MINUTE_MS = 60_000
const DAY_MS = 86_400_000
// US stocks trade 6.5 hours on about 252 days a year.
const STOCK_TRADING_SHARE = (252 * 6.5) / (365 * 24)

interface CachedRange {
  from: number
  to: number
  candles: Candle[]
}

export default class HistoryService implements IHistoryService {
  // Changing a strategy means asking for the same prices again and again.
  private cache = new Map<string, CachedRange>()
  private currentLoad: AbortController | null = null

  constructor(
    private historyRepository: IHistoryRepository,
    private marketService: IMarketService
  ) {}

  public getSelection(): HistorySelection {
    return historyStore((state) => state.selection)
  }

  public readSelection(): HistorySelection {
    return historyStore.getState().selection
  }

  public updateSelection(changes: Partial<HistorySelection>): void {
    const { selection, setSelection } = historyStore.getState()
    const next = { ...selection, ...changes }
    const sources = this.getSources(next.symbol)

    this.cancelLoad()
    setSelection({
      ...next,
      source: sources.includes(next.source) ? next.source : sources[0]
    })
  }

  public selectLastYears(years: number): void {
    this.updateSelection(
      getLastYears(years, this.marketService.getMarketTime())
    )
  }

  public getSources(symbol: SymbolId): HistorySource[] {
    return SYMBOLS[symbol].historySymbol
      ? ['binance', 'twelveData']
      : ['binance']
  }

  public hasApiKey(): boolean {
    return historyStore((state) => state.apiKey !== '')
  }

  public setApiKey(apiKey: string): void {
    historyStore.getState().setApiKey(apiKey.trim())
    this.cancelLoad()
  }

  public removeApiKey(): void {
    this.setApiKey('')
  }

  public getRequest(): HistoryRequest | null {
    const { from, source, symbol, timeframe, to } =
      historyStore.getState().selection
    const range = parseDateRange(from, to, this.marketService.getMarketTime())

    return range && { symbol, source, timeframe, ...range }
  }

  public getLoad(): HistoryLoad {
    return historyStore((state) => state.load)
  }

  public async load(): Promise<void> {
    this.cancelLoad()

    const { setLoad } = historyStore.getState()
    const request = this.getRequest()

    if (!request) {
      setLoad({ status: 'failed', reason: 'invalidRange' })
      return
    }

    const controller = new AbortController()

    this.currentLoad = controller
    setLoad({ status: 'loading', progress: { done: 0, isWaiting: false } })

    const result = await this.getCandles(request, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (!controller.signal.aborted) setLoad({ status: 'loading', progress })
      }
    })

    if (controller.signal.aborted) return

    this.currentLoad = null
    setLoad(
      result.ok
        ? { status: 'ready', request, candles: result.candles }
        : { status: 'failed', reason: result.reason }
    )
  }

  // Also clears what an earlier selection loaded, so the page never shows prices
  // that don't match the form.
  public cancelLoad(): void {
    const { load, setLoad } = historyStore.getState()

    this.currentLoad?.abort()
    this.currentLoad = null

    if (load.status !== 'idle') setLoad({ status: 'idle' })
  }

  // Finished candles only, so a result never changes once loaded.
  public async getCandles(
    request: HistoryRequest,
    options: HistoryLoadOptions = {}
  ): Promise<HistoryResult> {
    const { symbol, source, timeframe } = request
    const key = `${symbol}:${source}:${timeframe}`
    const stepMs = TIMEFRAME_SECONDS[timeframe] * 1000
    const now = this.marketService.getMarketTime()
    const from = request.from
    const to = Math.min(request.to, now)
    const isInRange = ({ time }: Candle) =>
      time * 1000 >= from && time * 1000 < to && time * 1000 + stepMs <= now
    const toResult = (candles: Candle[]): HistoryResult => {
      const inRange = candles.filter(isInRange)

      return inRange.length > 0
        ? { ok: true, candles: inRange }
        : { ok: false, reason: 'noData' }
    }

    if (!(from < to)) return { ok: false, reason: 'invalidRange' }

    const cached = this.cache.get(key)

    if (cached && cached.from <= from && cached.to >= to) {
      return toResult(cached.candles)
    }

    try {
      const range = { ...request, from, to }
      const candles =
        source === 'binance'
          ? await this.fetchFromBinance(range, stepMs, options)
          : await this.fetchFromTwelveData(range, stepMs, options)

      this.cache.delete(key)
      this.cache.set(key, {
        from,
        to,
        candles: candles.filter(({ time }) => time * 1000 + stepMs <= now)
      })

      if (this.cache.size > MAX_CACHED_RANGES) {
        this.cache.delete([...this.cache.keys()][0])
      }

      return toResult(candles)
    } catch (error) {
      if (error instanceof HistoryError && error.reason !== 'minuteLimit') {
        return { ok: false, reason: error.reason }
      }

      if (!options.signal?.aborted) console.error(error)

      return { ok: false, reason: 'unavailable' }
    }
  }

  private async fetchFromBinance(
    { symbol, timeframe, from, to }: HistoryRequest,
    stepMs: number,
    { onProgress, signal }: HistoryLoadOptions
  ): Promise<Candle[]> {
    // The range can start long before the symbol was listed.
    const [first] = await this.marketService.getHistoryCandles(
      symbol,
      timeframe,
      { limit: 1, startTime: from }
    )
    const start = first ? first.time * 1000 : to

    if (start >= to) return []
    if ((to - start) / stepMs > MAX_HISTORY_CANDLES) {
      throw new HistoryError('tooMany')
    }

    const pageMs = BINANCE_PAGE_SIZE * stepMs
    const starts = Array.from(
      { length: Math.ceil((to - start) / pageMs) },
      (_, index) => start + index * pageMs
    )
    const pages: Candle[][] = []
    let next = 0

    const work = async () => {
      while (next < starts.length) {
        const startTime = starts[next++]

        signal?.throwIfAborted()
        pages.push(
          await this.marketService.getHistoryCandles(symbol, timeframe, {
            limit: BINANCE_PAGE_SIZE,
            startTime,
            endTime: Math.min(startTime + pageMs, to) - 1
          })
        )
        onProgress?.({ done: pages.length / starts.length, isWaiting: false })
      }
    }

    await Promise.all(Array.from({ length: BINANCE_PARALLEL_REQUESTS }, work))

    return mergeCandles(pages)
  }

  // Each page is the newest part of its range, so this walks back from the end.
  private async fetchFromTwelveData(
    { symbol, timeframe, from, to }: HistoryRequest,
    stepMs: number,
    { onProgress, signal }: HistoryLoadOptions
  ): Promise<Candle[]> {
    const { historySymbol } = SYMBOLS[symbol]
    const { apiKey } = historyStore.getState()

    if (!historySymbol) throw new HistoryError('noData')
    if (!apiKey) throw new HistoryError('missingKey')

    const tradingShare = stepMs < DAY_MS ? STOCK_TRADING_SHARE : 1

    if (((to - from) / stepMs) * tradingShare > MAX_HISTORY_CANDLES) {
      throw new HistoryError('tooMany')
    }

    const pages: Candle[][] = []
    let end = to
    let isWaiting = false
    const report = () =>
      onProgress?.({ done: (to - end) / (to - from), isWaiting })

    while (end > from) {
      signal?.throwIfAborted()

      let page: Candle[]

      try {
        page = await this.historyRepository.fetchPage(
          historySymbol,
          timeframe,
          { apiKey, from, to: end, signal }
        )
      } catch (error) {
        if (
          !(error instanceof HistoryError) ||
          error.reason !== 'minuteLimit'
        ) {
          throw error
        }

        isWaiting = true
        report()
        await this.waitForNextMinute(signal)
        continue
      }

      pages.push(page)

      const oldest = page.at(0)

      if (!oldest || page.length < HISTORY_PAGE_SIZE) break
      if (oldest.time * 1000 >= end) break

      end = oldest.time * 1000
      isWaiting = false
      report()
    }

    return mergeCandles(pages)
  }

  private waitForNextMinute(signal?: AbortSignal): Promise<void> {
    // A second more, in case the clocks differ.
    const delay = MINUTE_MS - (Date.now() % MINUTE_MS) + 1000

    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, delay)

      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(signal.reason as Error)
      })
    })
  }
}
