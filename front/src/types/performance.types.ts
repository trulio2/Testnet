import type { Candle, SymbolId, Timeframe } from './market.types'
import type { Fill, LedgerEntry } from './trading.types'

export type JournalFill = Pick<
  Fill,
  | 'id'
  | 'market'
  | 'symbol'
  | 'side'
  | 'qty'
  | 'price'
  | 'fee'
  | 'realizedPnl'
  | 'time'
  | 'isLiquidation'
>

// Money that didn't come from trading.
export type JournalFlow = Pick<
  LedgerEntry,
  'id' | 'currency' | 'amount' | 'time'
> & { type: 'deposit' | 'lossCovered' }

// What the performance page is worked out from. The account itself only keeps its
// latest fills, so this keeps many more of them, without what the page doesn't need.
export interface Journal {
  // In milliseconds, like every time here unless it says otherwise.
  startedAt: number
  // Older fills were already gone, so it doesn't go back to the account's start.
  isPartial: boolean
  // Of anything the account did, so that nothing is added twice.
  lastId: number
  // In the order they were applied. Catching up can add one from an earlier time.
  fills: JournalFill[]
  flows: JournalFlow[]
}

// A fill that closed all or part of a position, or sold coins.
export interface ClosedTrade {
  id: number
  time: number
  symbol: SymbolId
  market: Fill['market']
  direction: 'long' | 'short'
  qty: number
  price: number
  // After its fees, including its share of what opening it cost.
  result: number
  isLiquidation: boolean
}

export interface SymbolPerformance {
  symbol: SymbolId
  closedCount: number
  wins: number
  closedResult: number
  // What is still open, after the fees paid to open it.
  openResult: number
  fees: number
  total: number
}

export interface PerformanceSummary {
  value: number
  profit: number
  // Everything that was ever put in, even if some was converted out again.
  paidIn: number
  // A rate: 0.1 is 10%. Null when nothing was put in.
  returnRate: number | null
  openResult: number
  // What a liquidation lost beyond the balance, which the account never pays.
  lossCovered: number
  fees: number
  closedCount: number
  wins: number
  winRate: number | null
  profitFactor: number | null
  averageWin: number | null
  averageLoss: number | null
  best: number | null
  worst: number | null
  symbols: SymbolPerformance[]
}

export interface ValuePoint {
  // In seconds, as charts and candles have it.
  time: number
  value: number
  putIn: number
}

export interface PerformancePrices {
  status: 'loading' | 'ready' | 'failed'
  timeframe: Timeframe
  // Up to when prices were asked for.
  loadedAt: number
  candles: Partial<Record<SymbolId, Candle[]>>
}

export interface Performance {
  summary: PerformanceSummary
  // The newest first.
  trades: ClosedTrade[]
  // Null until there are prices to work them out with.
  points: ValuePoint[] | null
  // A rate, as a share of the highest value before it.
  maxDrawdown: number | null
  // False until everything open has a price, since the results would be wrong.
  isReady: boolean
  isFailed: boolean
  isPartial: boolean
  startedAt: number
}

export interface JournalState {
  journal: Journal
  setJournal(journal: Journal): void
}

export interface PerformancePricesState {
  prices: PerformancePrices
  setPrices(changes: Partial<PerformancePrices>): void
}

export interface IPerformanceService {
  start(): void
  getJournal(): Journal
  getPrices(): PerformancePrices
  loadPrices(): Promise<void>
}
