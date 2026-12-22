import type {
  Currency,
  MarketFeed,
  OrderBook,
  SymbolId,
  TradeSide
} from './market.types'

export type OrderType = 'market' | 'limit' | 'stop'

export type Liquidity = 'maker' | 'taker'

export type TradeMarket = 'margin' | 'spot'

export type OrderRejection =
  | 'invalidQty'
  | 'invalidPrice'
  | 'belowMinNotional'
  | 'insufficientMargin'
  | 'insufficientFunds'
  | 'insufficientSpotBalance'
  | 'marketUnavailable'
  | 'stopWrongSide'
  | 'nothingToReduce'
  | 'exitsNotOpening'
  | 'invalidStopLoss'
  | 'invalidTakeProfit'

export interface ExitPrices {
  stopLoss?: number
  takeProfit?: number
}

export interface OrderRequest {
  symbol: SymbolId
  side: TradeSide
  type: OrderType
  qty: number
  // The limit price, or the price that sets off a stop.
  price?: number
  market?: TradeMarket
  // These two only apply to margin orders.
  isReduceOnly?: boolean
  exits?: ExitPrices
}

export interface Order {
  id: number
  market: TradeMarket
  symbol: SymbolId
  side: TradeSide
  qty: number
  price: number
  createdAt: number
  // Waits for the market to reach its price, then fills at market.
  isStop?: boolean
  // Can shrink a position but never open one, and goes when there's none to shrink.
  isReduceOnly?: boolean
  // Placed once this order fills.
  exits?: ExitPrices
  // Shared by a stop loss and a take profit: when one fills, the other is cancelled.
  exitGroup?: number
}

export interface Fill {
  id: number
  orderId: number
  market: TradeMarket
  symbol: SymbolId
  side: TradeSide
  qty: number
  price: number
  liquidity: Liquidity
  fee: number
  realizedPnl: number
  time: number
  isLiquidation?: boolean
  isStop?: boolean
}

export interface Position {
  symbol: SymbolId
  qty: number
  avgEntry: number
  updatedAt: number
}

// Bought coins held outright, such as BTC. USD isn't held this way: USD/BRL spot
// settles straight into the USD balance.
export interface SpotHolding {
  qty: number
  avgCost: number
}

export interface SpotHoldingView extends SpotHolding {
  symbol: SymbolId
  availableQty: number
  markPrice?: number
  value?: number
  unrealizedPnl: number
}

// What the account allows for spot trades on a symbol right now.
export interface SpotFunds {
  held: number
  sellable: number
  spendable: number
  takerRate: number
}

export interface PastSpotTrade {
  symbol: SymbolId
  side: TradeSide
  qty: number
  price: number
  time: number
}

export interface LiquidationNotice {
  id: number
  symbol: SymbolId
  qty: number
  price: number
  time: number
}

export type LedgerEntryType =
  | 'initial'
  | 'deposit'
  | 'trade'
  | 'liquidation'
  | 'lossCovered'
  | 'spotBuy'
  | 'spotSell'

export interface LedgerEntry {
  id: number
  type: LedgerEntryType
  currency: Currency
  amount: number
  balance: number
  time: number
  symbol?: SymbolId
}

export interface TradingAccount {
  balances: Record<Currency, number>
  positions: Partial<Record<SymbolId, Position>>
  openOrders: Order[]
  fills: Fill[]
  ledger: LedgerEntry[]
  liquidationNotices: LiquidationNotice[]
  leverage: Record<SymbolId, number>
  feeRates: Record<SymbolId, FeeRates>
  spot: Partial<Record<SymbolId, SpotHolding>>
  tradeMode: Record<SymbolId, TradeMarket>
  nextId: number
}

type OrderV5 = Omit<Order, 'market'>
type FillV5 = Omit<Fill, 'market'>

export type TradingAccountV5 = Omit<
  TradingAccount,
  'spot' | 'tradeMode' | 'openOrders' | 'fills'
> & {
  openOrders: OrderV5[]
  fills: FillV5[]
}

export type TradingAccountV4 = Omit<TradingAccountV5, 'feeRates'>

export type TradingAccountV3 = Omit<TradingAccountV4, 'leverage'>

export interface FeeRates {
  maker: number
  taker: number
}

export type FeeRatesResult =
  | { ok: true; account: TradingAccount }
  | { ok: false; reason: 'invalidFeeRates' }

export type SetFeeRatesResult =
  { ok: true } | { ok: false; reason: 'invalidFeeRates' }

export type LeverageRejection = 'invalidLeverage' | 'insufficientMargin'

export type LeverageResult =
  | { ok: true; account: TradingAccount }
  | { ok: false; reason: LeverageRejection }

export type SetLeverageResult =
  { ok: true } | { ok: false; reason: LeverageRejection }

type PositionsV2 = Partial<Record<SymbolId, Omit<Position, 'updatedAt'>>>

export interface TradingAccountV1 {
  walletBalance: number
  positions: PositionsV2
  openOrders: OrderV5[]
  fills: FillV5[]
  nextId: number
}

export interface TradingAccountV2 {
  balances: Record<Currency, number>
  positions: PositionsV2
  openOrders: OrderV5[]
  fills: FillV5[]
  ledger: LedgerEntry[]
  nextId: number
}

export type DepositResult =
  | { ok: true; account: TradingAccount; entry: LedgerEntry }
  | { ok: false; reason: 'invalidAmount' }

export type DepositFundsResult =
  { ok: true; entry: LedgerEntry } | { ok: false; reason: 'invalidAmount' }

export type MarkPrices = Partial<Record<SymbolId, number>>

export interface PriceCrossing {
  low: number
  high: number
}

export type OrderResult =
  | { ok: true; account: TradingAccount; fill?: Fill; order?: Order }
  | { ok: false; reason: OrderRejection }

export type PlaceOrderResult =
  | { ok: true; fill?: Fill; order?: Order }
  | { ok: false; reason: OrderRejection }

// What an order would do if it were placed now.
export type OrderPreview =
  | {
      ok: true
      // Can be less than asked for when it's reduce only.
      qty: number
      price: number
      value: number
      fee: number
      isImmediate: boolean
      // Of the whole position, once an order that fills now is in it.
      liquidationPrice?: number
    }
  | { ok: false; reason: OrderRejection }

export type OrderEvent =
  { kind: 'placed'; order: Order } | { kind: 'filled'; fill: Fill }

export interface AccountSummary {
  walletBalance: number
  unrealizedPnl: number
  equity: number
  usedMargin: number
  availableMargin: number
}

export interface PositionView extends Position {
  markPrice?: number
  unrealizedPnl: number
  liquidationPrice?: number
}

export interface OrderDraft {
  type: OrderType
  qty: string
  price: string
  stopLoss: string
  takeProfit: string
  isReduceOnly: boolean
}

export interface PriceMove {
  from: number
  to: number
  time: number
  // The price passed through everything in between, rather than jumping as it does
  // from one trade to the next.
  isPath?: boolean
}

interface SimulationEventBase {
  id: number
  symbol: SymbolId
  qty: number
  price: number
  time: number
  estimated?: boolean
}

export type SimulationEvent =
  | (SimulationEventBase & {
      kind: 'fill'
      market: TradeMarket
      side: TradeSide
      isStop?: boolean
    })
  | (SimulationEventBase & { kind: 'liquidation'; cancelledOrders: number })

export interface SimulationBalance {
  currency: Currency
  before: number
  after: number
}

export interface SimulationRun {
  status: 'running' | 'failed' | 'done'
  isVisible: boolean
  checkedUpTo: number
  events: SimulationEvent[]
  balances: SimulationBalance[]
  // Symbols whose missed time couldn't be loaded. On a failed run they're only set if
  // trading can go on without them, and on a finished one they still wait.
  blockedSymbols: SymbolId[]
}

export interface ITradingService {
  start(): void
  getSimulation(): SimulationRun | null
  retrySimulation(): void
  continueWithoutBlocked(): void
  isPaused(symbol: SymbolId): boolean
  dismissSimulation(): void
  getAccountSummary(currency: Currency): AccountSummary
  getLedger(): LedgerEntry[]
  depositFunds(currency: Currency, amount: number): DepositFundsResult
  getPositions(): PositionView[]
  getPosition(symbol: SymbolId): Position | undefined
  getLiquidationPrice(symbol: SymbolId): number | undefined
  getLiquidationNotices(): LiquidationNotice[]
  getSpendable(currency: Currency): number
  getSpotHolding(symbol: SymbolId): SpotHoldingView
  getSpotHoldings(): SpotHoldingView[]
  readClosingRequest(symbol: SymbolId, market: TradeMarket): OrderRequest | null
  getTradeMode(symbol: SymbolId): TradeMarket
  setTradeMode(symbol: SymbolId, mode: TradeMarket): void
  getLeverage(symbol: SymbolId): number
  setLeverage(symbol: SymbolId, leverage: number): SetLeverageResult
  getFeeRates(symbol: SymbolId): FeeRates
  setFeeRates(symbol: SymbolId, rates: FeeRates): SetFeeRatesResult
  resetFeeRates(symbol: SymbolId): void
  dismissLiquidationNotices(): void
  getOpenOrders(): Order[]
  getFills(): Fill[]
  getOrderDraft(symbol: SymbolId): OrderDraft
  updateOrderDraft(symbol: SymbolId, changes: Partial<OrderDraft>): void
  canTrade(symbol: SymbolId): boolean
  // For use outside a component.
  readSpotFunds(symbol: SymbolId): SpotFunds
  getMarketFillPrice(
    symbol: SymbolId,
    side: TradeSide,
    qty: number
  ): number | undefined
  fillPastSpot(trade: PastSpotTrade): PlaceOrderResult
  subscribeReset(listener: () => void): () => void
  getAccount(): TradingAccount
  readAccount(): TradingAccount
  subscribeAccount(listener: (account: TradingAccount) => void): () => void
  // Orders placed and filled now, without what is replayed from while the page was
  // closed.
  subscribeOrders(listener: (event: OrderEvent) => void): () => void
  getOrderPreview(request: OrderRequest): OrderPreview
  readOrderPreview(request: OrderRequest): OrderPreview
  placeOrder(request: OrderRequest): PlaceOrderResult
  cancelOrder(orderId: number): void
  resetAccount(): void
}

// How far each feed's market has been applied to the account. One can drop while
// the other keeps going, so each has its own time.
export type ProcessedTimes = Record<MarketFeed, number>

export interface TradingState {
  account: TradingAccount
  drafts: Partial<Record<SymbolId, OrderDraft>>
  processedAt: ProcessedTimes
  setAccount(account: TradingAccount): void
  setProcessedAt(times: Partial<ProcessedTimes>): void
  setDraft(symbol: SymbolId, draft: OrderDraft): void
}

export interface OrderSubmission {
  request: OrderRequest
  book: OrderBook | undefined
  marks: MarkPrices
  time: number
}
