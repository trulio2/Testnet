import type {
  AccountSummary,
  Currency,
  DepositResult,
  ExitPrices,
  FeeRates,
  FeeRatesResult,
  Fill,
  LedgerEntry,
  LeverageResult,
  LiquidationNotice,
  Liquidity,
  MarkPrices,
  Order,
  OrderBook,
  OrderPreview,
  OrderBookLevel,
  OrderRejection,
  OrderResult,
  OrderSubmission,
  PastSpotTrade,
  Position,
  PriceCrossing,
  PriceMove,
  SimulationEvent,
  SpotHoldingView,
  SymbolId,
  TradeMarket,
  TradeSide,
  TradingAccount,
  TradingAccountV1,
  TradingAccountV2,
  TradingAccountV3,
  TradingAccountV4,
  TradingAccountV5
} from '@/types'
import {
  CURRENCIES,
  LEVERAGE_OPTIONS,
  MAX_DEPOSIT,
  MAX_FEE_RATE,
  MIN_MAKER_FEE_RATE,
  roundToDecimals,
  SYMBOLS
} from '@/utils'

export const INITIAL_BALANCES: Record<Currency, number> = {
  USD: 100_000,
  BRL: 500_000
}
export const MAKER_FEE_RATE = 0.0002
export const TAKER_FEE_RATE = 0.0005
export const DEFAULT_FEE_RATES: FeeRates = {
  maker: MAKER_FEE_RATE,
  taker: TAKER_FEE_RATE
}
const FEE_RATE_DECIMALS = 6
export const MAINTENANCE_MARGIN_RATE = 0.005
export const MAX_FILLS = 200
const MAX_LEDGER_ENTRIES = 500
const MAX_LIQUIDATION_NOTICES = 20
const MONEY_DECIMALS = 2
const SYMBOL_IDS = Object.keys(SYMBOLS) as SymbolId[]

function createForSymbols<T>(create: () => T): Record<SymbolId, T> {
  return Object.fromEntries(SYMBOL_IDS.map((id) => [id, create()])) as Record<
    SymbolId,
    T
  >
}

const createDefaultLeverage = () => createForSymbols(() => 1)
const createDefaultTradeMode = () =>
  createForSymbols((): TradeMarket => 'margin')

function createInitialLedger(
  balances: Record<Currency, number>,
  firstId: number,
  time: number
): LedgerEntry[] {
  return CURRENCIES.map((currency, index) => ({
    id: firstId + index,
    type: 'initial',
    currency,
    amount: balances[currency],
    balance: balances[currency],
    time
  }))
}

function createDefaultFeeRates(): Record<SymbolId, FeeRates> {
  return createForSymbols(() => ({ ...DEFAULT_FEE_RATES }))
}

// A saved account only has settings for the symbols that existed when it was
// saved, so newer symbols start from the defaults.
export function addMissingSymbols(account: TradingAccount): TradingAccount {
  return {
    ...account,
    leverage: { ...createDefaultLeverage(), ...account.leverage },
    feeRates: { ...createDefaultFeeRates(), ...account.feeRates },
    tradeMode: { ...createDefaultTradeMode(), ...account.tradeMode }
  }
}

export function createAccount(time = 0): TradingAccount {
  return {
    balances: { ...INITIAL_BALANCES },
    positions: {},
    openOrders: [],
    fills: [],
    ledger: createInitialLedger(INITIAL_BALANCES, 1, time),
    liquidationNotices: [],
    leverage: createDefaultLeverage(),
    feeRates: createDefaultFeeRates(),
    spot: {},
    tradeMode: createDefaultTradeMode(),
    nextId: CURRENCIES.length + 1
  }
}

// Saved accounts before the USD and BRL split held one USD balance and converted
// USD/BRL fees and PnL to USD at the fill price, which this reverses.
export function migrateAccountFromV1(
  account: TradingAccountV1,
  time: number
): TradingAccountV2 {
  const balances = { USD: account.walletBalance, BRL: INITIAL_BALANCES.BRL }

  return {
    balances,
    positions: account.positions,
    openOrders: account.openOrders,
    fills: account.fills.map((fill) =>
      SYMBOLS[fill.symbol].quote === 'USD'
        ? fill
        : {
            ...fill,
            fee: fill.fee * fill.price,
            realizedPnl: fill.realizedPnl * fill.price
          }
    ),
    ledger: createInitialLedger(balances, account.nextId, time),
    nextId: account.nextId + CURRENCIES.length
  }
}

// Positions start counting from the upgrade: catch-up only replays liquidations
// after a position's last change, so an old position isn't judged on old prices.
export function migrateAccountFromV2(
  account: TradingAccountV2,
  time: number
): TradingAccountV3 {
  const positions: TradingAccount['positions'] = {}

  for (const position of Object.values(account.positions)) {
    positions[position.symbol] = { ...position, updatedAt: time }
  }

  return { ...account, positions, liquidationNotices: [] }
}

export function migrateAccountFromV3(
  account: TradingAccountV3
): TradingAccountV4 {
  return { ...account, leverage: createDefaultLeverage() }
}

export function migrateAccountFromV4(
  account: TradingAccountV4
): TradingAccountV5 {
  return { ...account, feeRates: createDefaultFeeRates() }
}

// Everything traded before spot existed was margin.
export function migrateAccountFromV5(
  account: TradingAccountV5
): TradingAccount {
  return {
    ...account,
    openOrders: account.openOrders.map((order) => ({
      ...order,
      market: 'margin'
    })),
    fills: account.fills.map((fill) => ({ ...fill, market: 'margin' })),
    spot: {},
    tradeMode: createDefaultTradeMode()
  }
}

const BALANCE_DUST = 1e-8

function appendLedgerEntry(
  account: TradingAccount,
  entry: Omit<LedgerEntry, 'id' | 'balance'>
): { account: TradingAccount; entry: LedgerEntry } {
  const sum = account.balances[entry.currency] + entry.amount
  // Spending a whole balance can leave float noise, which would show as "-0.00".
  const balance = Math.abs(sum) < BALANCE_DUST ? 0 : sum
  const created = { ...entry, id: account.nextId, balance }

  return {
    entry: created,
    account: {
      ...account,
      balances: { ...account.balances, [entry.currency]: balance },
      ledger: [created, ...account.ledger].slice(0, MAX_LEDGER_ENTRIES),
      nextId: account.nextId + 1
    }
  }
}

export function addDeposit(
  account: TradingAccount,
  currency: Currency,
  amount: number,
  time: number
): DepositResult {
  const rounded = roundToDecimals(amount, MONEY_DECIMALS)

  if (!Number.isFinite(rounded) || rounded <= 0 || rounded > MAX_DEPOSIT) {
    return { ok: false, reason: 'invalidAmount' }
  }

  return {
    ok: true,
    ...appendLedgerEntry(account, {
      type: 'deposit',
      currency,
      amount: rounded,
      time
    })
  }
}

// Fills against the visible levels. An order larger than the visible book takes
// its remainder at the worst visible price.
export function getBookFillPrice(
  levels: OrderBookLevel[],
  qty: number
): number | undefined {
  const worst = levels.at(-1)

  if (!worst) return undefined

  let remaining = qty
  let cost = 0

  for (const level of levels) {
    const taken = Math.min(remaining, level.qty)

    cost += taken * level.price
    remaining -= taken

    if (remaining <= 0) break
  }

  return (cost + Math.max(remaining, 0) * worst.price) / qty
}

// The margin a symbol can need if its open orders fill. Long and short sides
// are alternatives, and the part of an order that only closes the position adds
// no exposure, so a take-profit on an open position costs nothing.
function getSymbolMargin(
  symbol: SymbolId,
  position: Position | undefined,
  orders: Order[],
  leverage: number
): number {
  const positionQty = position?.qty ?? 0
  const positionValue = position ? Math.abs(positionQty) * position.avgEntry : 0
  let longValue = positionQty > 0 ? positionValue : 0
  let shortValue = positionQty < 0 ? positionValue : 0
  let closableByBuys = Math.max(-positionQty, 0)
  let closableBySells = Math.max(positionQty, 0)

  for (const order of orders) {
    if (
      order.symbol !== symbol ||
      order.market !== 'margin' ||
      order.isReduceOnly
    ) {
      continue
    }

    if (order.side === 'buy') {
      const closing = Math.min(order.qty, closableByBuys)

      closableByBuys -= closing
      longValue += (order.qty - closing) * order.price
    } else {
      const closing = Math.min(order.qty, closableBySells)

      closableBySells -= closing
      shortValue += (order.qty - closing) * order.price
    }
  }

  return Math.max(longValue, shortValue) / leverage
}

// A base that is itself a wallet currency, as USD is on USD/BRL, settles into that
// balance. Any other base, such as BTC, is kept as a spot holding.
function getBaseCurrency(symbol: SymbolId): Currency | undefined {
  return CURRENCIES.find((currency) => currency === SYMBOLS[symbol].base)
}

// What resting spot orders have set aside in a currency, with no leverage: buys
// hold their full cost and fee, and sells of a currency hold what they'll deliver.
function getSpotReservation(currency: Currency, account: TradingAccount) {
  return account.openOrders.reduce((total, order) => {
    if (order.market !== 'spot') return total

    if (order.side === 'sell') {
      return getBaseCurrency(order.symbol) === currency
        ? total + order.qty
        : total
    }

    if (SYMBOLS[order.symbol].quote !== currency) return total

    const rates = account.feeRates[order.symbol]
    const rate = Math.max(order.isStop ? rates.taker : rates.maker, 0)

    return total + order.qty * order.price * (1 + rate)
  }, 0)
}

function getUsedMargin(currency: Currency, account: TradingAccount) {
  const { positions, openOrders, leverage } = account

  return (Object.keys(SYMBOLS) as SymbolId[])
    .filter((symbol) => SYMBOLS[symbol].quote === currency)
    .reduce(
      (total, symbol) =>
        total +
        getSymbolMargin(
          symbol,
          positions[symbol],
          openOrders,
          leverage[symbol]
        ),
      getSpotReservation(currency, account)
    )
}

// In the symbol's quote currency.
export function getUnrealizedPnl(position: Position, markPrice?: number) {
  if (markPrice === undefined) return 0

  return position.qty * (markPrice - position.avgEntry)
}

export function getAccountSummary(
  account: TradingAccount,
  currency: Currency,
  marks: MarkPrices
): AccountSummary {
  const unrealizedPnl = Object.values(account.positions)
    .filter((position) => SYMBOLS[position.symbol].quote === currency)
    .reduce(
      (total, position) =>
        total + getUnrealizedPnl(position, marks[position.symbol]),
      0
    )
  const walletBalance = account.balances[currency]
  const equity = walletBalance + unrealizedPnl
  const usedMargin = getUsedMargin(currency, account)

  return {
    walletBalance,
    unrealizedPnl,
    equity,
    usedMargin,
    availableMargin: equity - usedMargin
  }
}

// Spot buys can only spend real money: never more than the balance, and never
// profit that only exists on paper or margin other positions and orders need.
export function getSpendable(
  account: TradingAccount,
  currency: Currency,
  marks: MarkPrices
): number {
  const { availableMargin, walletBalance } = getAccountSummary(
    account,
    currency,
    marks
  )
  const free = walletBalance - getSpotReservation(currency, account)

  return Math.max(Math.min(availableMargin, free), 0)
}

// What can still be sold once open spot sells have set theirs aside. Selling a
// currency spends it, so it follows the same limit as anything else using that
// balance, rounded down so the amount shown can always be sold.
function getAvailableSpotQty(
  account: TradingAccount,
  symbol: SymbolId,
  marks: MarkPrices
) {
  const { qtyDecimals } = SYMBOLS[symbol]
  const baseCurrency = getBaseCurrency(symbol)

  if (baseCurrency) {
    const factor = 10 ** qtyDecimals
    // Tidied first, or float noise such as 0.3 - 0.1 would cost a whole step.
    const steps = roundToDecimals(
      getSpendable(account, baseCurrency, marks) * factor,
      6
    )

    return Math.floor(steps) / factor
  }

  const reserved = account.openOrders
    .filter(
      (order) =>
        order.market === 'spot' &&
        order.side === 'sell' &&
        order.symbol === symbol
    )
    .reduce((total, order) => total + order.qty, 0)

  // Above zero, since float noise here would otherwise round to -0.
  return Math.max(
    roundToDecimals((account.spot[symbol]?.qty ?? 0) - reserved, qtyDecimals),
    0
  )
}

// For a currency base the balance is shown as the holding, with no cost basis:
// that money has many sources, so it has no meaningful average cost.
export function getSpotHoldingView(
  account: TradingAccount,
  symbol: SymbolId,
  marks: MarkPrices = {}
): SpotHoldingView {
  const baseCurrency = getBaseCurrency(symbol)
  const markPrice = marks[symbol]
  const availableQty = getAvailableSpotQty(account, symbol, marks)

  if (baseCurrency) {
    return {
      symbol,
      qty: account.balances[baseCurrency],
      avgCost: 0,
      availableQty,
      markPrice,
      unrealizedPnl: 0
    }
  }

  const qty = account.spot[symbol]?.qty ?? 0
  const avgCost = account.spot[symbol]?.avgCost ?? 0

  return {
    symbol,
    qty,
    avgCost,
    availableQty,
    markPrice,
    value: markPrice === undefined ? undefined : qty * markPrice,
    unrealizedPnl: markPrice === undefined ? 0 : qty * (markPrice - avgCost)
  }
}

export function changeTradeMode(
  account: TradingAccount,
  symbol: SymbolId,
  mode: TradeMarket
): TradingAccount {
  return { ...account, tradeMode: { ...account.tradeMode, [symbol]: mode } }
}

interface FillInput {
  orderId: number
  symbol: SymbolId
  side: TradeSide
  qty: number
  price: number
  liquidity: Liquidity
  time: number
  isLiquidation?: boolean
  isStop?: boolean
}

// Never touches positions: a spot trade moves money between the symbol's quote
// balance and either its base balance or its spot holding. A currency base gets
// its own ledger entry, so each balance still adds up from its entries.
function applySpotFill(
  account: TradingAccount,
  { orderId, symbol, side, qty, price, liquidity, time, isStop }: FillInput
): { account: TradingAccount; fill: Fill } {
  const config = SYMBOLS[symbol]
  const baseCurrency = getBaseCurrency(symbol)
  const holding = account.spot[symbol]
  const heldQty = holding?.qty ?? 0
  const avgCost = holding?.avgCost ?? 0
  const signedQty = side === 'buy' ? qty : -qty
  const nextQty = roundToDecimals(heldQty + signedQty, config.qtyDecimals)
  const fee = qty * price * account.feeRates[symbol][liquidity]
  const realizedPnl =
    side === 'sell' && !baseCurrency ? qty * (price - avgCost) : 0
  const spot = { ...account.spot }

  if (baseCurrency) {
    // Nothing to hold: the base is applied to its balance below.
  } else if (nextQty === 0) {
    delete spot[symbol]
  } else {
    spot[symbol] = {
      qty: nextQty,
      avgCost:
        side === 'buy' ? (heldQty * avgCost + qty * price) / nextQty : avgCost
    }
  }

  const fill: Fill = {
    id: account.nextId,
    orderId,
    market: 'spot',
    symbol,
    side,
    qty,
    price,
    liquidity,
    fee,
    realizedPnl,
    time,
    ...(isStop ? { isStop } : {})
  }
  const type = side === 'buy' ? 'spotBuy' : 'spotSell'
  const { account: settledQuote } = appendLedgerEntry(
    { ...account, nextId: account.nextId + 1 },
    {
      type,
      currency: config.quote,
      amount: -signedQty * price - fee,
      time,
      symbol
    }
  )
  const settled = baseCurrency
    ? appendLedgerEntry(settledQuote, {
        type,
        currency: baseCurrency,
        amount: signedQty,
        time,
        symbol
      }).account
    : settledQuote

  return {
    fill,
    account: {
      ...settled,
      spot,
      fills: [fill, ...account.fills].slice(0, MAX_FILLS)
    }
  }
}

function applyFill(
  account: TradingAccount,
  input: FillInput
): { account: TradingAccount; fill: Fill } {
  const {
    orderId,
    symbol,
    side,
    qty,
    price,
    liquidity,
    time,
    isLiquidation,
    isStop
  } = input
  const config = SYMBOLS[symbol]
  const current = account.positions[symbol]
  const currentQty = current?.qty ?? 0
  const currentEntry = current?.avgEntry ?? 0
  const signedQty = side === 'buy' ? qty : -qty
  const isClosing =
    currentQty !== 0 && Math.sign(currentQty) !== Math.sign(signedQty)
  const closedQty = isClosing ? Math.min(Math.abs(currentQty), qty) : 0
  const realizedPnl = closedQty * (price - currentEntry) * Math.sign(currentQty)
  const nextQty = roundToDecimals(currentQty + signedQty, config.qtyDecimals)

  let nextEntry = price

  if (!isClosing) {
    nextEntry =
      (Math.abs(currentQty) * currentEntry + qty * price) / Math.abs(nextQty)
  } else if (Math.sign(nextQty) === Math.sign(currentQty)) {
    nextEntry = currentEntry
  }

  const feeRate = account.feeRates[symbol][liquidity]
  const fee = qty * price * feeRate
  const positions = { ...account.positions }

  if (nextQty === 0) delete positions[symbol]
  else {
    positions[symbol] = {
      symbol,
      qty: nextQty,
      avgEntry: nextEntry,
      updatedAt: time
    }
  }

  const fill: Fill = {
    id: account.nextId,
    orderId,
    market: 'margin',
    symbol,
    side,
    qty,
    price,
    liquidity,
    fee,
    realizedPnl,
    time,
    ...(isLiquidation ? { isLiquidation } : {}),
    ...(isStop ? { isStop } : {})
  }

  const { account: settled } = appendLedgerEntry(
    { ...account, nextId: account.nextId + 1 },
    {
      type: isLiquidation ? 'liquidation' : 'trade',
      currency: config.quote,
      amount: realizedPnl - fee,
      time,
      symbol
    }
  )

  return {
    fill,
    account: {
      ...settled,
      positions,
      fills: [fill, ...account.fills].slice(0, MAX_FILLS)
    }
  }
}

// How much of a position an order on this side could close.
function getClosableQty(
  account: TradingAccount,
  symbol: SymbolId,
  side: TradeSide
) {
  const positionQty = account.positions[symbol]?.qty ?? 0

  return Math.max(side === 'sell' ? positionQty : -positionQty, 0)
}

// A stop loss has to be on the losing side of the entry and a take profit on the
// winning side. An order that fills right away also needs its stop past the price
// it could be closed at now, or the stop would go off at once.
function getExitsRejection(
  { side, price }: Order,
  { stopLoss, takeProfit }: ExitPrices,
  closePrice: number | undefined
): OrderRejection | null {
  const direction = side === 'buy' ? 1 : -1
  const isBeyond = (exit: number, from: number, sign: number) =>
    Number.isFinite(exit) && exit > 0 && sign * (exit - from) > 0

  if (
    stopLoss !== undefined &&
    !(
      isBeyond(stopLoss, price, -direction) &&
      isBeyond(stopLoss, closePrice ?? price, -direction)
    )
  ) {
    return 'invalidStopLoss'
  }

  return takeProfit !== undefined && !isBeyond(takeProfit, price, direction)
    ? 'invalidTakeProfit'
    : null
}

function roundExits(
  { stopLoss, takeProfit }: ExitPrices,
  decimals: number
): ExitPrices | undefined {
  if (stopLoss === undefined && takeProfit === undefined) return undefined

  return {
    ...(stopLoss === undefined
      ? {}
      : { stopLoss: roundToDecimals(stopLoss, decimals) }),
    ...(takeProfit === undefined
      ? {}
      : { takeProfit: roundToDecimals(takeProfit, decimals) })
  }
}

export function submitOrder(
  account: TradingAccount,
  { request, book, marks, time }: OrderSubmission
): OrderResult {
  const { symbol, side, type, market = 'margin' } = request
  const config = SYMBOLS[symbol]
  const isMargin = market === 'margin'
  const isReduceOnly = isMargin && request.isReduceOnly === true
  const exits =
    isMargin && !isReduceOnly
      ? roundExits(request.exits ?? {}, config.priceDecimals)
      : undefined
  const closableQty = getClosableQty(account, symbol, side)
  const requestedQty = roundToDecimals(request.qty, config.qtyDecimals)

  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    return { ok: false, reason: 'invalidQty' }
  }

  if (isReduceOnly && closableQty === 0) {
    return { ok: false, reason: 'nothingToReduce' }
  }

  const qty = isReduceOnly ? Math.min(requestedQty, closableQty) : requestedQty

  if (exits && qty <= closableQty) {
    return { ok: false, reason: 'exitsNotOpening' }
  }

  const levels = side === 'buy' ? book?.asks : book?.bids
  const best = levels?.[0]?.price

  if (!levels || best === undefined) {
    return { ok: false, reason: 'marketUnavailable' }
  }

  const isStop = type === 'stop'
  const orderPrice =
    type === 'market'
      ? undefined
      : roundToDecimals(request.price ?? NaN, config.priceDecimals)

  if (
    orderPrice !== undefined &&
    (!Number.isFinite(orderPrice) || orderPrice <= 0)
  ) {
    return { ok: false, reason: 'invalidPrice' }
  }

  // For a limit order this means it can fill now. A stop waits for the market to
  // get worse, so it has to be on the side a limit order would fill from.
  const crossesBook =
    orderPrice !== undefined &&
    (side === 'buy' ? orderPrice >= best : orderPrice <= best)

  if (isStop && (!crossesBook || orderPrice === best)) {
    return { ok: false, reason: 'stopWrongSide' }
  }

  const isImmediate = type === 'market' || (crossesBook && !isStop)
  const referencePrice =
    orderPrice === undefined
      ? (getBookFillPrice(levels, qty) as number)
      : isImmediate
        ? best
        : orderPrice

  const order: Order = {
    id: account.nextId,
    market,
    symbol,
    side,
    qty,
    price: referencePrice,
    createdAt: time,
    ...(isStop ? { isStop } : {}),
    ...(isReduceOnly ? { isReduceOnly } : {}),
    ...(exits ? { exits } : {})
  }
  const fee =
    qty *
    referencePrice *
    account.feeRates[symbol][isImmediate || isStop ? 'taker' : 'maker']
  const closingLevels = side === 'buy' ? book?.bids : book?.asks
  const rejection =
    (exits &&
      getExitsRejection(
        order,
        exits,
        isImmediate ? closingLevels?.[0]?.price : undefined
      )) ||
    (isMargin
      ? getMarginRejection(account, order, fee, marks)
      : getSpotRejection(account, order, fee, marks))

  if (rejection) return { ok: false, reason: rejection }

  const withId = { ...account, nextId: account.nextId + 1 }

  if (isImmediate) {
    const { account: filled, fill } = fillOrder(withId, order, 'taker', time)

    return { ok: true, account: filled, fill }
  }

  return {
    ok: true,
    order,
    account: { ...withId, openOrders: [...withId.openOrders, order] }
  }
}

// Fills a spot trade at a price and time from the past, under the same limits as one
// placed now. For what a strategy would have done while the page was closed.
// Tries the order out on a copy, so it says exactly what placing it would.
export function previewOrder(
  account: TradingAccount,
  submission: OrderSubmission
): OrderPreview {
  const result = submitOrder(account, submission)

  if (!result.ok) return result

  const { fill } = result
  const order = (fill ?? result.order) as Fill | Order
  const { market, price, qty, symbol } = order
  const value = qty * price
  const { maker, taker } = account.feeRates[symbol]

  return {
    ok: true,
    qty,
    price,
    value,
    fee: fill ? fill.fee : value * (order.isStop ? taker : maker),
    isImmediate: fill !== undefined,
    liquidationPrice:
      fill && market === 'margin'
        ? getLiquidationPrice(result.account, symbol, submission.marks)
        : undefined
  }
}

export function fillSpotAt(
  account: TradingAccount,
  { symbol, side, qty, price, time }: PastSpotTrade,
  marks: MarkPrices
): OrderResult {
  const order: Order = {
    id: account.nextId,
    market: 'spot',
    symbol,
    side,
    qty,
    price,
    createdAt: time
  }
  const fee = qty * price * account.feeRates[symbol].taker
  const rejection = getSpotRejection(account, order, fee, marks)

  return rejection
    ? { ok: false, reason: rejection }
    : {
        ok: true,
        ...fillOrder(
          { ...account, nextId: account.nextId + 1 },
          order,
          'taker',
          time
        )
      }
}

function fillOrder(
  account: TradingAccount,
  order: Order,
  liquidity: Liquidity,
  time: number
) {
  const input = {
    orderId: order.id,
    symbol: order.symbol,
    side: order.side,
    qty: order.qty,
    price: order.price,
    liquidity,
    time,
    isStop: order.isStop
  }

  if (order.market === 'spot') return applySpotFill(account, input)

  const { account: filled, fill } = applyFill(account, input)
  const settled = placeExits(dropSpentExits(filled, order), order, fill)

  return {
    fill,
    account: order.isStop
      ? coverLoss(settled, SYMBOLS[order.symbol].quote, time)
      : settled
  }
}

// A stop loss and take profit cancel each other, and a reduce-only order has
// nothing left to do once its position is closed or turned around.
function dropSpentExits(
  account: TradingAccount,
  { symbol, exitGroup }: Order
): TradingAccount {
  return {
    ...account,
    openOrders: account.openOrders.filter(
      (other) =>
        (exitGroup === undefined || other.exitGroup !== exitGroup) &&
        (!other.isReduceOnly ||
          other.symbol !== symbol ||
          getClosableQty(account, symbol, other.side) > 0)
    )
  }
}

// Covers only what the order added, so exits never close more than it opened. A
// jump can fill a stop order past its own take profit, which then closes at the
// price it was filled at.
function placeExits(
  account: TradingAccount,
  { id, symbol, side, exits }: Order,
  { qty: filledQty, price, time }: Fill
): TradingAccount {
  const exitSide = side === 'buy' ? 'sell' : 'buy'
  const qty = Math.min(filledQty, getClosableQty(account, symbol, exitSide))

  if (!exits || qty === 0) return account

  const { stopLoss, takeProfit } = exits
  const base = {
    market: 'margin' as const,
    symbol,
    side: exitSide as TradeSide,
    qty,
    createdAt: time,
    isReduceOnly: true,
    exitGroup: id
  }
  const placed: Order[] = []

  if (stopLoss !== undefined) {
    placed.push({
      ...base,
      id: account.nextId,
      price: stopLoss,
      isStop: true
    })
  }

  if (takeProfit !== undefined) {
    placed.push({
      ...base,
      id: account.nextId + placed.length,
      price:
        side === 'buy'
          ? Math.max(takeProfit, price)
          : Math.min(takeProfit, price)
    })
  }

  return {
    ...account,
    openOrders: [...account.openOrders, ...placed],
    nextId: account.nextId + placed.length
  }
}

// A jump past the point where the balance runs out would leave it negative, so it
// stops at zero and a ledger entry shows the loss that was covered. Positions still
// open in the currency may make up for it, so those wait for liquidation instead.
function coverLoss(
  account: TradingAccount,
  currency: Currency,
  time: number
): TradingAccount {
  const balance = account.balances[currency]
  const hasPositions = Object.values(account.positions).some(
    ({ symbol }) => SYMBOLS[symbol].quote === currency
  )

  return balance >= 0 || hasPositions
    ? account
    : appendLedgerEntry(account, {
        type: 'lossCovered',
        currency,
        amount: -balance,
        time
      }).account
}

// Sets off an order the market reached. A reduce-only order closes no more than is
// left of the position. A spot stop can fill above the price its money was set
// aside at, so it buys what the balance still covers, which may be nothing.
function executeOrder(
  account: TradingAccount,
  order: Order,
  price: number,
  time: number
): { account: TradingAccount; fill?: Fill } {
  const { symbol, side, market, isStop } = order
  const liquidity: Liquidity = isStop ? 'taker' : 'maker'
  const remaining = {
    ...account,
    openOrders: account.openOrders.filter(({ id }) => id !== order.id)
  }
  let qty = getExecutableQty(account, order)

  if (isStop && market === 'spot' && side === 'buy') {
    const { quote, qtyDecimals } = SYMBOLS[symbol]
    const factor = 10 ** qtyDecimals
    const free = account.balances[quote] - getSpotReservation(quote, remaining)
    const unitCost = price * (1 + Math.max(account.feeRates[symbol].taker, 0))
    // Tidied first, or float noise would cost a whole step.
    const steps = roundToDecimals((free / unitCost) * factor, 6)

    qty = Math.min(qty, Math.floor(steps) / factor)
  }

  return qty > 0
    ? fillOrder(remaining, { ...order, qty, price }, liquidity, time)
    : { account: remaining }
}

function getExecutableQty(account: TradingAccount, order: Order) {
  return order.isReduceOnly
    ? Math.min(order.qty, getClosableQty(account, order.symbol, order.side))
    : order.qty
}

// Resting orders wait for a better price and stops for a worse one.
function isOrderReached(
  { side, price, isStop }: Order,
  { low, high }: PriceCrossing
) {
  return (side === 'buy') !== (isStop === true) ? low <= price : high >= price
}

// Never better than the price that set it off.
function getWorsePrice(side: TradeSide, prices: number[]) {
  return side === 'buy' ? Math.max(...prices) : Math.min(...prices)
}

function getMarginRejection(
  account: TradingAccount,
  order: Order,
  fee: number,
  marks: MarkPrices
): OrderRejection | null {
  const { symbol, side, qty, price } = order
  const config = SYMBOLS[symbol]
  const positionQty = account.positions[symbol]?.qty ?? 0
  const isReducing =
    positionQty !== 0 &&
    (side === 'buy') !== positionQty > 0 &&
    qty <= Math.abs(positionQty)

  if (!isReducing && qty * price < config.minNotional) {
    return 'belowMinNotional'
  }

  const { equity } = getAccountSummary(account, config.quote, marks)
  const marginBefore = getUsedMargin(config.quote, account)
  const marginAfter = getUsedMargin(config.quote, {
    ...account,
    openOrders: [...account.openOrders, order]
  })

  // Orders that don't add exposure stay allowed so an underwater position can
  // always be closed.
  return marginAfter > marginBefore && marginAfter + Math.max(fee, 0) > equity
    ? 'insufficientMargin'
    : null
}

function getSpotRejection(
  account: TradingAccount,
  order: Order,
  fee: number,
  marks: MarkPrices
): OrderRejection | null {
  const { symbol, side, qty, price } = order
  const config = SYMBOLS[symbol]

  if (side === 'sell') {
    const available = getAvailableSpotQty(account, symbol, marks)

    if (qty > available) return 'insufficientSpotBalance'

    // Selling everything is always allowed, so a small leftover isn't stuck.
    return qty < available && qty * price < config.minNotional
      ? 'belowMinNotional'
      : null
  }

  if (qty * price < config.minNotional) return 'belowMinNotional'

  const cost = qty * price + Math.max(fee, 0)

  return cost > getSpendable(account, config.quote, marks)
    ? 'insufficientFunds'
    : null
}

// Fills every open order the market touched, oldest first. Stops fill against the
// book, or at the price that set them off if the book hasn't caught up with it.
// Returns the same account object when nothing fills so callers can skip the store
// write.
export function matchRestingOrders(
  account: TradingAccount,
  symbol: SymbolId,
  crossing: PriceCrossing,
  time: number,
  book?: OrderBook
): TradingAccount {
  const matched = account.openOrders
    .filter(
      (order) => order.symbol === symbol && isOrderReached(order, crossing)
    )
    .sort((a, b) => a.id - b.id)

  return matched.reduce((result, order) => {
    // An earlier fill can cancel this one.
    if (!result.openOrders.some(({ id }) => id === order.id)) return result

    const isBuy = order.side === 'buy'
    const bookPrice = getBookFillPrice(
      (isBuy ? book?.asks : book?.bids) ?? [],
      getExecutableQty(result, order)
    )
    const price = order.isStop
      ? getWorsePrice(order.side, [
          order.price,
          isBuy ? crossing.high : crossing.low,
          bookPrice ?? order.price
        ])
      : order.price

    return executeOrder(result, order, price, time).account
  }, account)
}

// The price at which a position's currency runs out of margin: where equity meets
// the maintenance margin of its positions. Undefined when no price can reach it,
// such as a long whose balance covers the whole fall to zero.
export function getLiquidationPrice(
  account: TradingAccount,
  symbol: SymbolId,
  marks: MarkPrices
): number | undefined {
  const position = account.positions[symbol]

  if (!position) return undefined

  const { quote } = SYMBOLS[symbol]
  const rate = MAINTENANCE_MARGIN_RATE
  const size = Math.abs(position.qty)
  const reserve = Object.values(account.positions)
    .filter(
      (other) =>
        other.symbol !== symbol && SYMBOLS[other.symbol].quote === quote
    )
    .reduce((total, other) => {
      const mark = marks[other.symbol] ?? other.avgEntry

      return (
        total +
        other.qty * (mark - other.avgEntry) -
        Math.abs(other.qty) * mark * rate
      )
    }, account.balances[quote])
  const price =
    position.qty > 0
      ? (size * position.avgEntry - reserve) / (size * (1 - rate))
      : (reserve + size * position.avgEntry) / (size * (1 + rate))

  return price > 0 ? price : undefined
}

// Whether an order needs a currency's balance to fill: its quote, except a spot
// sell, which only needs what it delivers.
function dependsOnCurrency(order: Order, currency: Currency) {
  return order.market === 'spot' && order.side === 'sell'
    ? getBaseCurrency(order.symbol) === currency
    : SYMBOLS[order.symbol].quote === currency
}

// Closes every position in the currency and cancels the orders that need its
// balance, which may be gone. Spot holdings aren't collateral, so they stay.
function liquidateCurrency(
  account: TradingAccount,
  symbol: SymbolId,
  price: number,
  marks: MarkPrices,
  time: number
): TradingAccount {
  const { quote } = SYMBOLS[symbol]
  const notices: LiquidationNotice[] = []
  let result: TradingAccount = {
    ...account,
    openOrders: account.openOrders.filter(
      (order) => !dependsOnCurrency(order, quote)
    )
  }

  for (const position of Object.values(account.positions)) {
    if (SYMBOLS[position.symbol].quote !== quote) continue

    const closePrice = roundToDecimals(
      position.symbol === symbol
        ? price
        : (marks[position.symbol] ?? position.avgEntry),
      SYMBOLS[position.symbol].priceDecimals
    )
    const { account: closed, fill } = applyFill(
      { ...result, nextId: result.nextId + 1 },
      {
        orderId: result.nextId,
        symbol: position.symbol,
        side: position.qty > 0 ? 'sell' : 'buy',
        qty: Math.abs(position.qty),
        price: closePrice,
        liquidity: 'taker',
        time,
        isLiquidation: true
      }
    )

    result = closed
    notices.push({
      id: fill.id,
      symbol: position.symbol,
      qty: position.qty,
      price: closePrice,
      time
    })
  }

  result = coverLoss(result, quote, time)

  return {
    ...result,
    liquidationNotices: [...notices, ...result.liquidationNotices].slice(
      0,
      MAX_LIQUIDATION_NOTICES
    )
  }
}

// Returns the same account when nothing is breached so callers can skip the store
// write.
export function liquidateIfBreached(
  account: TradingAccount,
  symbol: SymbolId,
  markPrice: number,
  marks: MarkPrices,
  time: number
): TradingAccount {
  const position = account.positions[symbol]
  const liquidationPrice = getLiquidationPrice(account, symbol, marks)

  if (!position || liquidationPrice === undefined) return account

  const isBreached =
    position.qty > 0
      ? markPrice <= liquidationPrice
      : markPrice >= liquidationPrice

  return isBreached
    ? liquidateCurrency(account, symbol, markPrice, marks, time)
    : account
}

export function hasExposure(account: TradingAccount) {
  return (
    account.openOrders.length > 0 || Object.keys(account.positions).length > 0
  )
}

export function isSymbolExposed(account: TradingAccount, symbol: SymbolId) {
  return (
    account.positions[symbol] !== undefined ||
    account.openOrders.some((order) => order.symbol === symbol)
  )
}

function isLiquidationActive(
  position: Position,
  price: number,
  reached: number
) {
  return position.qty > 0 ? reached <= price : reached >= price
}

// Whether a price range could set anything off, counting only orders and positions
// that existed before the given time. The range may come from before they did, so a
// yes means "look closer" rather than "this happened".
export function hasTriggerInRange(
  account: TradingAccount,
  symbol: SymbolId,
  crossing: PriceCrossing,
  before: number,
  marks: MarkPrices
) {
  const position = account.positions[symbol]
  const liquidationPrice = getLiquidationPrice(account, symbol, marks)

  return (
    account.openOrders.some(
      (order) =>
        order.symbol === symbol &&
        order.createdAt < before &&
        isOrderReached(order, crossing)
    ) ||
    (position !== undefined &&
      liquidationPrice !== undefined &&
      position.updatedAt < before &&
      isLiquidationActive(
        position,
        liquidationPrice,
        position.qty > 0 ? crossing.low : crossing.high
      ))
  )
}

// What the market reaches first on its way between two prices: the nearest of the
// open orders and the liquidation price. An order goes before a liquidation at
// the same price, then the oldest order first.
function getNextTrigger(
  account: TradingAccount,
  symbol: SymbolId,
  { from, to, time }: PriceMove,
  marks: MarkPrices
) {
  const position = account.positions[symbol]
  const liquidationPrice = getLiquidationPrice(account, symbol, marks)
  const direction = to <= from ? -1 : 1
  const orders = account.openOrders
    .filter(
      (order) =>
        order.symbol === symbol &&
        order.createdAt <= time &&
        isOrderReached(order, { low: to, high: to })
    )
    .sort((a, b) => direction * (a.price - b.price) || a.id - b.id)
  const nextOrder = orders.at(0)
  const isLiquidated =
    position !== undefined &&
    liquidationPrice !== undefined &&
    position.updatedAt <= time &&
    isLiquidationActive(position, liquidationPrice, to)

  if (
    isLiquidated &&
    (!nextOrder || direction * (liquidationPrice - nextOrder.price) < 0)
  ) {
    return { liquidationPrice: liquidationPrice as number }
  }

  return nextOrder && { order: nextOrder }
}

// Applies everything a price move sets off, working it out again after each event
// because a fill moves the liquidation price and a liquidation cancels orders. A
// liquidation closes at its price, or at the starting price if that's already past
// it. A stop closes where the price landed, since nothing traded in between, unless
// the move is a path that passed through its price.
export function applyPriceMove(
  account: TradingAccount,
  symbol: SymbolId,
  move: PriceMove,
  marks: MarkPrices
): { account: TradingAccount; events: SimulationEvent[] } {
  const events: SimulationEvent[] = []
  let current = account

  for (;;) {
    const trigger = getNextTrigger(current, symbol, move, marks)

    if (!trigger) return { account: current, events }

    if (trigger.order) {
      const { order } = trigger
      const price = order.isStop
        ? getWorsePrice(order.side, [
            order.price,
            move.isPath ? move.from : move.to
          ])
        : order.price
      const { account: next, fill } = executeOrder(
        current,
        order,
        price,
        move.time
      )

      current = next

      if (!fill) continue

      events.push({
        kind: 'fill',
        id: fill.id,
        symbol,
        market: order.market,
        side: order.side,
        qty: fill.qty,
        price: fill.price,
        time: move.time,
        ...(order.isStop ? { isStop: true } : {})
      })
      continue
    }

    const position = current.positions[symbol] as Position
    const before = current
    const closePrice =
      position.qty > 0
        ? Math.min(trigger.liquidationPrice, move.from)
        : Math.max(trigger.liquidationPrice, move.from)

    current = liquidateCurrency(current, symbol, closePrice, marks, move.time)

    const cancelledOrders = before.openOrders.length - current.openOrders.length

    const known = new Set(before.liquidationNotices.map(({ id }) => id))

    for (const notice of current.liquidationNotices) {
      if (known.has(notice.id)) continue

      events.push({
        kind: 'liquidation',
        id: notice.id,
        symbol: notice.symbol,
        qty: notice.qty,
        price: notice.price,
        time: notice.time,
        cancelledOrders
      })
    }
  }
}

export function dismissNotices(account: TradingAccount): TradingAccount {
  return { ...account, liquidationNotices: [] }
}

// Raising leverage only frees margin. Lowering it is refused when the margin it
// would need is more than the equity can cover.
export function changeLeverage(
  account: TradingAccount,
  symbol: SymbolId,
  leverage: number,
  marks: MarkPrices
): LeverageResult {
  if (!LEVERAGE_OPTIONS.includes(leverage)) {
    return { ok: false, reason: 'invalidLeverage' }
  }

  const { quote } = SYMBOLS[symbol]
  const next = {
    ...account,
    leverage: { ...account.leverage, [symbol]: leverage }
  }
  const marginAfter = getUsedMargin(quote, next)
  const { equity, usedMargin } = getAccountSummary(account, quote, marks)

  if (marginAfter > usedMargin && marginAfter > equity) {
    return { ok: false, reason: 'insufficientMargin' }
  }

  return { ok: true, account: next }
}

// A negative maker rate is a rebate, as some exchanges pay. New rates apply to
// every later fill, including orders already resting.
export function changeFeeRates(
  account: TradingAccount,
  symbol: SymbolId,
  { maker, taker }: FeeRates
): FeeRatesResult {
  const rates = {
    maker: roundToDecimals(maker, FEE_RATE_DECIMALS),
    taker: roundToDecimals(taker, FEE_RATE_DECIMALS)
  }

  if (
    !(rates.maker >= MIN_MAKER_FEE_RATE && rates.maker <= MAX_FEE_RATE) ||
    !(rates.taker >= 0 && rates.taker <= MAX_FEE_RATE)
  ) {
    return { ok: false, reason: 'invalidFeeRates' }
  }

  return {
    ok: true,
    account: { ...account, feeRates: { ...account.feeRates, [symbol]: rates } }
  }
}

export function cancelOpenOrder(
  account: TradingAccount,
  orderId: number
): TradingAccount {
  return {
    ...account,
    openOrders: account.openOrders.filter((order) => order.id !== orderId)
  }
}
