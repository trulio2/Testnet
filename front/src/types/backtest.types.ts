import type {
  HistoryFailure,
  HistoryLoadOptions,
  HistoryProgress,
  HistoryRequest
} from './history.types'
import type {
  CandleValues,
  MovingAverageMethod,
  PivotLevelName,
  PivotPeriod,
  PivotType
} from './indicator.types'
import type { Candle, SymbolId, Timeframe, TradeSide } from './market.types'

export type AverageTimeframe = Timeframe | '1w'

export type BollingerBand = 'upper' | 'basis' | 'lower'

export type IchimokuLine =
  | 'cloudTop'
  | 'cloudBottom'
  | 'conversion'
  | 'base'
  | 'leadingA'
  | 'leadingB'
  // The close the lagging span is drawn at. The price being above it is the same as
  // the lagging span being above the price.
  | 'lagging'

export type MacdLine = 'signal' | 'zero'

// What a candle's close, or an indicator's own line, is compared with.
export type ConditionTarget =
  | { type: 'price'; price: number }
  | {
      type: 'movingAverage'
      method: MovingAverageMethod
      length: number
      timeframe: AverageTimeframe
    }
  | {
      type: 'pivot'
      pivotType: PivotType
      period: PivotPeriod
      level: PivotLevelName
    }
  // The average buy price plus a percentage, which can be negative. Never met while
  // nothing is held.
  | { type: 'averageCost'; percent: number }
  | {
      type: 'bollinger'
      length: number
      multiplier: number
      band: BollingerBand
      timeframe: AverageTimeframe
    }
  | {
      type: 'ichimoku'
      conversionPeriods: number
      basePeriods: number
      laggingPeriods: number
      displacement: number
      line: IchimokuLine
      timeframe: AverageTimeframe
    }
  // The rest aren't compared with the close, but have a line of their own.
  | {
      type: 'ichimokuCross'
      conversionPeriods: number
      basePeriods: number
      timeframe: AverageTimeframe
    }
  | {
      type: 'rsi'
      length: number
      level: number
      timeframe: AverageTimeframe
    }
  | {
      type: 'macd'
      fastLength: number
      slowLength: number
      signalLength: number
      line: MacdLine
      timeframe: AverageTimeframe
    }

// What a condition is about, which is on the left of its comparison.
export type ConditionSubject = 'price' | 'ichimokuCross' | 'rsi' | 'macd'

// What the price can be compared with.
export type PriceTargetType = Exclude<
  ConditionTarget['type'],
  Exclude<ConditionSubject, 'price'>
>

export type Comparison = 'below' | 'above' | 'crossesBelow' | 'crossesAbove'

export interface StrategyCondition {
  id: number
  isRequired: boolean
  comparison: Comparison
  target: ConditionTarget
}

export type BuySize =
  // In the quote currency, fee included.
  | { type: 'amount'; value: number }
  | { type: 'percentOfCapital'; value: number }
  | { type: 'percentOfCash'; value: number }

export type SellSize =
  | { type: 'quantity'; value: number }
  | { type: 'percentOfHolding'; value: number }

// How often a rule can act while its conditions stay true.
export type RuleRepeat = { type: 'once' } | { type: 'every'; candles: number }

interface RuleBase {
  id: number
  conditions: StrategyCondition[]
  // How many of the conditions that aren't required must also be true.
  minOptional: number
  repeat: RuleRepeat
}

export type StrategyRule =
  | (RuleBase & { side: 'buy'; size: BuySize })
  | (RuleBase & { side: 'sell'; size: SellSize })

export interface Strategy {
  rules: StrategyRule[]
  startingBalance: number
  // The most the holding may have cost, or null for no limit.
  maxInvested: number | null
}

// The strategy's own money and holding.
export interface Portfolio {
  cash: number
  qty: number
  averagePrice: number
  // Paid for what is still held.
  buyFees: number
}

export interface RuleState {
  // Acted since its conditions last became true.
  hasActed: boolean
  // Candles checked since then.
  candlesSince: number
}

export type RuleStates = Record<number, RuleState>

export interface BacktestCosts {
  // Rates, not percentages: 0.0005 is 0.05%.
  feeRate: number
  slippageRate: number
}

export interface BacktestConfig extends BacktestCosts {
  request: HistoryRequest
  strategy: Strategy
}

export interface BacktestTrade {
  id: number
  ruleId: number
  // The conditions that were true when the rule acted.
  conditionIds: number[]
  side: TradeSide
  // The candle it filled in, at the open. The rule was met when the one before
  // closed. In seconds, like candles.
  time: number
  price: number
  qty: number
  fee: number
  // After the fees of both sides. Null for buys.
  realizedPnl: number | null
  holdingAfter: number
  cashAfter: number
}

export interface EquityPoint {
  time: number
  equity: number
  // What the same money would be worth if it had all been spent at the start.
  buyAndHold: number
}

export interface BacktestStats {
  startingBalance: number
  finalEquity: number
  profit: number
  // Rates: 0.1 is 10%.
  returnRate: number
  buyAndHoldRate: number
  maxDrawdownRate: number
  buyAndHoldDrawdownRate: number
  realizedPnl: number
  // What the holding left at the end would add, after what it cost to buy.
  unrealizedPnl: number
  feesPaid: number
  buys: number
  sells: number
  // Null without any sells.
  winRate: number | null
  // Money won for each unit lost. Null when nothing was lost.
  profitFactor: number | null
  // The share of candles that closed with something held.
  timeInvestedRate: number
}

// A condition without a value yet at the start, such as an average that needs more
// candles than there are. `from` is null when it never gets one.
export interface LateCondition {
  conditionId: number
  from: number | null
}

export type MarketTarget = Exclude<ConditionTarget, { type: 'averageCost' }>

// What the strategy compared the price with, for each candle of the test.
export interface TargetLine {
  target: MarketTarget
  values: CandleValues
  // The indicator's own line that was compared with it, when it wasn't the price.
  subject?: CandleValues
}

export interface BacktestResult {
  candles: Candle[]
  targetLines: TargetLine[]
  trades: BacktestTrade[]
  equity: EquityPoint[]
  stats: BacktestStats
  holding: { qty: number; averagePrice: number }
  lateConditions: LateCondition[]
}

export type StrategyProblemReason =
  | 'noBuyRule'
  | 'noConditions'
  | 'tooManyOptional'
  | 'invalidNumber'
  | 'timeframeTooSmall'
  | 'unknownLevel'
  | 'fastNotShorter'

export interface StrategyProblem {
  reason: StrategyProblemReason
  ruleId?: number
  conditionId?: number
}

export type BacktestOutcome =
  | { ok: true; result: BacktestResult }
  | { ok: false; reason: HistoryFailure }
  | { ok: false; reason: 'invalidStrategy'; problems: StrategyProblem[] }

export type StrategyTemplate =
  | 'weeklyPivots'
  | 'averageCross'
  | 'targetAndStop'
  | 'trendDips'
  | 'scaleIn'
  | 'breakout'
  | 'blank'

export interface SavedStrategy {
  id: number
  // Empty until the user names it. The template's name is shown meanwhile, so it
  // follows the language.
  name: string
  template: StrategyTemplate
  slippageRate: number
  strategy: Strategy
}

// What a link carries. The dates stay out, because "the last year" goes stale.
export type SharedStrategy = Omit<SavedStrategy, 'id'> & {
  symbol: SymbolId
  timeframe: Timeframe
}

// A finished run without its candles, small enough to keep and compare.
export interface PastRun {
  id: number
  name: string
  template: StrategyTemplate
  config: BacktestConfig
  // The first and last candle tested, in seconds.
  start: number
  end: number
  stats: BacktestStats
}

export type BacktestRun =
  | { status: 'idle' }
  | { status: 'running'; progress: HistoryProgress }
  | { status: 'failed'; reason: HistoryFailure }
  | { status: 'ready'; config: BacktestConfig; result: BacktestResult }

export interface BacktestState {
  strategies: SavedStrategy[]
  activeId: number
  run: BacktestRun
  // The newest first.
  pastRuns: PastRun[]
  setStrategies(strategies: SavedStrategy[], activeId: number): void
  setRun(run: BacktestRun): void
  setPastRuns(pastRuns: PastRun[]): void
}

export interface IBacktestService {
  getStrategies(): SavedStrategy[]
  getActiveStrategy(): SavedStrategy
  selectStrategy(id: number): void
  addStrategy(template: StrategyTemplate): void
  duplicateStrategy(name: string): void
  deleteStrategy(): void
  updateSaved(
    changes: Partial<Pick<SavedStrategy, 'name' | 'slippageRate'>>
  ): void
  // Each of these changes the active strategy.
  updateStrategy(change: (strategy: Strategy) => Strategy): void
  getProblems(strategy: Strategy, timeframe: Timeframe): StrategyProblem[]
  getRun(): BacktestRun
  // Tests the active strategy on the selected prices.
  start(feeRate: number): Promise<void>
  // Tests every saved strategy that has no problems on the same prices.
  startAll(feeRate: number): Promise<void>
  getPastRuns(): PastRun[]
  // Goes back to what a past run tested, as a copy when it has changed since.
  openPastRun(id: number, copyName: string): void
  removePastRun(id: number): void
  clearPastRuns(): void
  getShareLink(): string
  readShared(text: string): SharedStrategy | null
  addShared(shared: SharedStrategy): void
  cancel(): void
  run(
    config: BacktestConfig,
    options?: HistoryLoadOptions
  ): Promise<BacktestOutcome>
}
