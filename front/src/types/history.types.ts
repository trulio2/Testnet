import type { Candle, SymbolId, Timeframe } from './market.types'

// Where past prices come from. Binance only has stocks since they were listed there
// in 2026. Twelve Data has the real shares for decades, with the user's own key.
export type HistorySource = 'binance' | 'twelveData'

export type HistoryFailure =
  | 'invalidRange'
  | 'missingKey'
  | 'invalidKey'
  | 'planLimit'
  | 'dailyLimit'
  | 'tooMany'
  | 'noData'
  | 'unavailable'

// Times in milliseconds. `to` is not included.
export interface HistoryRequest {
  symbol: SymbolId
  source: HistorySource
  timeframe: Timeframe
  from: number
  to: number
}

export type HistoryResult =
  { ok: true; candles: Candle[] } | { ok: false; reason: HistoryFailure }

export interface HistoryProgress {
  // From 0 to 1.
  done: number
  // Paused until the source's per-minute limit resets.
  isWaiting: boolean
}

export interface HistoryLoadOptions {
  signal?: AbortSignal
  onProgress?: (progress: HistoryProgress) => void
}

// Dates as YYYY-MM-DD in UTC, both included.
export interface HistorySelection {
  symbol: SymbolId
  source: HistorySource
  timeframe: Timeframe
  from: string
  to: string
}

export type HistoryLoad =
  | { status: 'idle' }
  | { status: 'loading'; progress: HistoryProgress }
  | { status: 'failed'; reason: HistoryFailure }
  | { status: 'ready'; request: HistoryRequest; candles: Candle[] }

export interface FetchHistoryOptions {
  apiKey: string
  from: number
  to: number
  signal?: AbortSignal
}

export interface IHistoryRepository {
  // The newest candles in the range, oldest first, up to the page size.
  fetchPage(
    historySymbol: string,
    timeframe: Timeframe,
    options: FetchHistoryOptions
  ): Promise<Candle[]>
}

export interface IHistoryService {
  getSelection(): HistorySelection
  // The same, for use outside a component.
  readSelection(): HistorySelection
  updateSelection(changes: Partial<HistorySelection>): void
  selectLastYears(years: number): void
  getSources(symbol: SymbolId): HistorySource[]
  hasApiKey(): boolean
  setApiKey(apiKey: string): void
  removeApiKey(): void
  // What the selection asks for, or null when its dates don't make a period.
  getRequest(): HistoryRequest | null
  getLoad(): HistoryLoad
  load(): Promise<void>
  cancelLoad(): void
  getCandles(
    request: HistoryRequest,
    options?: HistoryLoadOptions
  ): Promise<HistoryResult>
}

export interface HistoryState {
  apiKey: string
  selection: HistorySelection
  load: HistoryLoad
  setApiKey(apiKey: string): void
  setSelection(selection: HistorySelection): void
  setLoad(load: HistoryLoad): void
}
