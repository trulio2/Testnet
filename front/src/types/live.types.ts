import type {
  BacktestTrade,
  MarketTarget,
  Portfolio,
  RuleStates,
  SavedStrategy,
  Strategy,
  StrategyTemplate
} from './backtest.types'
import type { SymbolId, Timeframe, TradeSide } from './market.types'

export type LiveTrade = BacktestTrade & {
  // Filled at a past price, because the page was closed at the time.
  isMissed: boolean
}

export interface LiveIssue {
  side: TradeSide
  // `soldByHand` is about its coins having been sold outside the strategy.
  reason: 'noFunds' | 'noCoins' | 'refused' | 'soldByHand'
  // In milliseconds, like every time below.
  time: number
}

// A strategy trading the account's spot money. It keeps the rules it was started with,
// so editing the saved one doesn't change what is running.
export interface LiveStrategy {
  id: number
  name: string
  template: StrategyTemplate
  symbol: SymbolId
  timeframe: Timeframe
  strategy: Strategy
  slippageRate: number
  startedAt: number
  // The close of the last candle its rules were checked on.
  checkedUntil: number
  portfolio: Portfolio
  states: RuleStates
  // The newest last. Only the latest are kept, and `tradeCount` counts them all.
  trades: LiveTrade[]
  tradeCount: number
  issue: LiveIssue | null
  // Null while it runs. The price values what it left behind.
  stopped: { time: number; price: number } | null
}

export interface LiveHealth {
  status: 'waiting' | 'failed'
  // What its conditions need that there aren't enough past prices for yet.
  missing: MarketTarget[]
}

export type StartLiveFailure =
  'invalidStrategy' | 'symbolBusy' | 'insufficientFunds' | 'marketUnavailable'

export type StartLiveResult =
  { ok: true } | { ok: false; reason: StartLiveFailure }

export interface LiveState {
  runs: LiveStrategy[]
  health: Record<number, LiveHealth>
  setRuns(runs: LiveStrategy[]): void
  setHealth(id: number, health: LiveHealth): void
}

export interface ILiveService {
  start(): void
  getRuns(): LiveStrategy[]
  getHealth(id: number): LiveHealth | undefined
  startStrategy(
    saved: SavedStrategy,
    symbol: SymbolId,
    timeframe: Timeframe
  ): StartLiveResult
  // Leaves what it bought in the account, or sells it first. False when that sale
  // was refused, and then it keeps running.
  stopStrategy(id: number, isSelling: boolean): boolean
  removeStrategy(id: number): void
}
