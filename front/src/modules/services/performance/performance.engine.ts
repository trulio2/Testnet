import type {
  Candle,
  ClosedTrade,
  Currency,
  Journal,
  JournalFill,
  JournalFlow,
  MarkPrices,
  PerformancePrices,
  PerformanceSummary,
  SymbolId,
  SymbolPerformance,
  Timeframe,
  TradingAccount,
  ValuePoint
} from '@/types'
import { roundToDecimals, SYMBOLS, TIMEFRAME_SECONDS } from '@/utils'
import { getMaxDrawdown } from '../backtest/backtest.stats'
import { MAX_FILLS } from '../trading/trading.engine'

const MAX_JOURNAL_FILLS = 5_000
// Enough for a smooth line, and always a single request for each symbol.
const MAX_POINTS = 600

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

const getSignedQty = ({ qty, side }: JournalFill) =>
  side === 'buy' ? qty : -qty

// Spot USD/BRL moves money between the two balances, so there it's a conversion:
// neither side makes or loses anything but the fee.
const isConversion = ({ market, symbol }: JournalFill) =>
  market === 'spot' && SYMBOLS[symbol].base === 'USD'

const toJournalFill = ({
  id,
  market,
  symbol,
  side,
  qty,
  price,
  fee,
  realizedPnl,
  time,
  isLiquidation
}: JournalFill): JournalFill => ({
  id,
  market,
  symbol,
  side,
  qty,
  price,
  fee,
  realizedPnl,
  time,
  ...(isLiquidation ? { isLiquidation } : {})
})

export const createJournal = (): Journal => ({
  startedAt: 0,
  isPartial: false,
  lastId: 0,
  fills: [],
  flows: []
})

function getNewFlows(
  { ledger }: TradingAccount,
  isNew: (item: { id: number }) => boolean
): JournalFlow[] {
  return ledger
    .flatMap(({ amount, currency, id, time, type }) =>
      isNew({ id }) && (type === 'deposit' || type === 'lossCovered')
        ? [{ id, type, currency, amount, time }]
        : []
    )
    .reverse()
}

// Nothing from before its oldest fill counts once older ones are gone.
function trimJournal(journal: Journal): Journal {
  const fills = journal.fills.slice(-MAX_JOURNAL_FILLS)

  if (!journal.isPartial && fills.length === journal.fills.length) {
    return journal
  }

  const startedAt =
    fills.length > 0
      ? Math.min(...fills.map(({ time }) => time))
      : journal.startedAt

  return {
    ...journal,
    startedAt,
    isPartial: true,
    fills,
    flows: journal.flows.filter(({ time }) => time >= startedAt)
  }
}

// Starts over from what the account still has.
export function seedJournal(account: TradingAccount): Journal {
  const fills = account.fills.map(toJournalFill).reverse()

  return trimJournal({
    startedAt: Math.min(
      ...[...account.ledger, ...fills].map(({ time }) => time)
    ),
    isPartial:
      fills.length >= MAX_FILLS ||
      !account.ledger.some(({ type }) => type === 'initial'),
    lastId: account.nextId - 1,
    fills,
    flows: getNewFlows(account, () => true)
  })
}

// Adds what the account did since the last time. The same journal when that's
// nothing, so callers can skip saving it.
export function updateJournal(
  journal: Journal,
  account: TradingAccount
): Journal {
  const isNew = ({ id }: { id: number }) => id > journal.lastId
  const oldest = account.fills.at(-1)
  const initial = account.ledger.find(({ type }) => type === 'initial')

  if (
    journal.lastId === 0 ||
    // The account was reset.
    account.nextId <= journal.lastId ||
    // It's about another account, since this one is older.
    (!journal.isPartial && initial && initial.time < journal.startedAt) ||
    // So much happened at once that some of it is gone already.
    (oldest && account.fills.length >= MAX_FILLS && isNew(oldest))
  ) {
    return seedJournal(account)
  }

  const fills = account.fills.filter(isNew).map(toJournalFill).reverse()
  const flows = getNewFlows(account, isNew)

  if (fills.length === 0 && flows.length === 0) return journal

  return trimJournal({
    ...journal,
    // The account is created with this computer's clock, which can be ahead of the
    // exchange's.
    startedAt: Math.min(
      journal.startedAt,
      ...[...fills, ...flows].map(({ time }) => time)
    ),
    lastId: account.nextId - 1,
    fills: [...journal.fills, ...fills],
    flows: [...journal.flows, ...flows]
  })
}

interface MoneyFlow {
  time: number
  amount: number
}

// What was put into a currency or taken out of it, without counting as a result.
function getMoneyFlows(
  { fills, flows }: Journal,
  currency: Currency
): MoneyFlow[] {
  return [
    ...flows.filter(
      (flow) => flow.type === 'deposit' && flow.currency === currency
    ),
    ...fills.filter(isConversion).flatMap((fill) => {
      const { base, quote } = SYMBOLS[fill.symbol]
      const { price, time } = fill
      const signedQty = getSignedQty(fill)

      if (currency === base) return [{ time, amount: signedQty }]
      if (currency === quote) return [{ time, amount: -signedQty * price }]

      return []
    })
  ]
}

const getHeldQty = (
  { positions, spot }: TradingAccount,
  symbol: SymbolId,
  market: JournalFill['market']
) => (market === 'spot' ? spot[symbol]?.qty : positions[symbol]?.qty) ?? 0

export interface TradeResults {
  // In the order they were applied.
  trades: ClosedTrade[]
  symbols: Omit<SymbolPerformance, 'openResult' | 'total'>[]
  // Paid to open what is still open, by symbol.
  openFees: Partial<Record<SymbolId, number>>
}

// Pairs each closing fill with its share of the fees paid to open what it closed.
export function getTradeResults(
  account: TradingAccount,
  { fills }: Journal,
  currency: Currency
): TradeResults {
  const own = fills.filter(({ symbol }) => SYMBOLS[symbol].quote === currency)
  const books = new Map<string, { qty: number; fees: number }>()
  const trades: ClosedTrade[] = []
  const openFees: TradeResults['openFees'] = {}
  const symbols = new Map<SymbolId, TradeResults['symbols'][number]>()
  const getSymbol = (symbol: SymbolId) => {
    const entry = symbols.get(symbol) ?? {
      symbol,
      closedCount: 0,
      wins: 0,
      closedResult: 0,
      fees: 0
    }

    symbols.set(symbol, entry)

    return entry
  }

  for (const market of ['margin', 'spot'] as const) {
    for (const { id } of Object.values(SYMBOLS)) {
      if (SYMBOLS[id].quote !== currency) continue

      const held = getHeldQty(account, id, market)

      if (held !== 0) getSymbol(id)

      // What was already open when the journal starts.
      const qty =
        held -
        sum(
          own
            .filter((fill) => fill.symbol === id && fill.market === market)
            .map(getSignedQty)
        )

      books.set(`${market}:${id}`, {
        qty: roundToDecimals(qty, SYMBOLS[id].qtyDecimals),
        fees: 0
      })
    }
  }

  for (const fill of own) {
    const { fee, id, isLiquidation, market, price, symbol, time } = fill
    const entry = getSymbol(symbol)

    entry.fees += fee

    if (isConversion(fill)) {
      entry.closedResult -= fee
      continue
    }

    const book = books.get(`${market}:${symbol}`)

    if (!book) continue

    const signedQty = getSignedQty(fill)
    const isClosing =
      book.qty !== 0 && Math.sign(book.qty) !== Math.sign(signedQty)
    const closedQty = isClosing ? Math.min(Math.abs(book.qty), fill.qty) : 0
    const closingFee = fee * (closedQty / fill.qty)

    if (closedQty > 0) {
      const openingFee = book.fees * (closedQty / Math.abs(book.qty))
      const result = fill.realizedPnl - closingFee - openingFee

      book.fees -= openingFee
      entry.closedCount++
      entry.closedResult += result

      if (result > 0) entry.wins++

      trades.push({
        id,
        time,
        symbol,
        market,
        direction: book.qty > 0 ? 'long' : 'short',
        qty: closedQty,
        price,
        result,
        isLiquidation: isLiquidation === true
      })
    }

    book.fees += fee - closingFee
    book.qty = roundToDecimals(
      book.qty + signedQty,
      SYMBOLS[symbol].qtyDecimals
    )
  }

  for (const symbol of symbols.keys()) {
    openFees[symbol] =
      (books.get(`margin:${symbol}`)?.fees ?? 0) +
      (books.get(`spot:${symbol}`)?.fees ?? 0)
  }

  return { trades, symbols: [...symbols.values()], openFees }
}

// Before its first price arrives, something open counts as unchanged.
function getUnrealized(
  { positions, spot }: TradingAccount,
  symbol: SymbolId,
  marks: MarkPrices
): number {
  const mark = marks[symbol]
  const position = positions[symbol]
  const holding = spot[symbol]

  if (mark === undefined) return 0

  return (
    (position ? position.qty * (mark - position.avgEntry) : 0) +
    (holding ? holding.qty * (mark - holding.avgCost) : 0)
  )
}

// The balance and everything open, in one currency.
export function getAccountValue(
  account: TradingAccount,
  currency: Currency,
  marks: MarkPrices
): number {
  const own = Object.values(SYMBOLS).filter(({ quote }) => quote === currency)

  return (
    account.balances[currency] +
    sum(
      own.map(({ id }) => {
        const holding = account.spot[id]

        return (
          getUnrealized(account, id, marks) +
          (holding ? holding.qty * holding.avgCost : 0)
        )
      })
    )
  )
}

export function getSummary(
  account: TradingAccount,
  journal: Journal,
  { openFees, symbols, trades }: TradeResults,
  currency: Currency,
  marks: MarkPrices
): PerformanceSummary {
  const rows = symbols
    .map((entry): SymbolPerformance => {
      const openResult =
        getUnrealized(account, entry.symbol, marks) -
        (openFees[entry.symbol] ?? 0)

      return { ...entry, openResult, total: entry.closedResult + openResult }
    })
    .sort((a, b) => b.total - a.total)
  const lossCovered = sum(
    journal.flows
      .filter(
        (flow) => flow.type === 'lossCovered' && flow.currency === currency
      )
      .map(({ amount }) => amount)
  )
  const value = getAccountValue(account, currency, marks)
  const profit = sum(rows.map(({ total }) => total)) + lossCovered
  const takenOut = sum(
    getMoneyFlows(journal, currency).map(({ amount }) => Math.max(-amount, 0))
  )
  const paidIn = value - profit + takenOut
  const results = trades.map(({ result }) => result)
  const wins = results.filter((result) => result > 0)
  const losses = results.filter((result) => result < 0)
  const getAverage = (values: number[]) =>
    values.length > 0 ? sum(values) / values.length : null

  return {
    value,
    profit,
    paidIn,
    returnRate: paidIn > 0 ? profit / paidIn : null,
    openResult: sum(rows.map(({ openResult }) => openResult)),
    lossCovered,
    fees: sum(rows.map(({ fees }) => fees)),
    closedCount: results.length,
    wins: wins.length,
    winRate: results.length > 0 ? wins.length / results.length : null,
    profitFactor: losses.length > 0 ? sum(wins) / -sum(losses) : null,
    averageWin: getAverage(wins),
    averageLoss: getAverage(losses),
    best: wins.length > 0 ? wins.reduce((a, b) => Math.max(a, b)) : null,
    worst: losses.length > 0 ? losses.reduce((a, b) => Math.min(a, b)) : null,
    symbols: rows
  }
}

export function getChartTimeframe(from: number, to: number): Timeframe {
  const timeframes = Object.keys(TIMEFRAME_SECONDS) as Timeframe[]

  return (
    timeframes.find(
      (timeframe) =>
        (to - from) / (TIMEFRAME_SECONDS[timeframe] * 1000) <= MAX_POINTS
    ) ?? '1d'
  )
}

// Every symbol whose past prices the value depends on.
export function getTradedSymbols(
  account: TradingAccount,
  { fills }: Journal
): SymbolId[] {
  const traded = new Set(
    fills.filter((fill) => !isConversion(fill)).map(({ symbol }) => symbol)
  )

  return Object.values(SYMBOLS)
    .map(({ id }) => id)
    .filter((id) => traded.has(id) || account.positions[id] || account.spot[id])
}

// The last close by then. A candle's own open covers the time before it closes.
function createPriceReader(
  candles: Candle[],
  fills: JournalFill[],
  stepMs: number
) {
  let index = candles.length - 1

  // Only ever asked about earlier and earlier times.
  return (time: number): number | undefined => {
    while (index >= 0 && candles[index].time * 1000 + stepMs > time) index--

    if (index >= 0) return candles[index].close

    return (
      candles.at(0)?.open ??
      // No prices loaded for it yet.
      (fills.findLast((fill) => fill.time <= time) ?? fills.at(0))?.price
    )
  }
}

// What the account was worth over time. It goes back from what it is now, undoing
// each fill and deposit on the way: that needs no more than the prices of what was
// held, and works for time the page was closed. The value now is left to the caller,
// since it changes with every price.
export function getPastValues(
  account: TradingAccount,
  journal: Journal,
  currency: Currency,
  { candles, loadedAt, timeframe }: PerformancePrices
): ValuePoint[] {
  const stepMs = TIMEFRAME_SECONDS[timeframe] * 1000
  const own = Object.values(SYMBOLS).filter(({ quote }) => quote === currency)
  const held = new Map<SymbolId, number>()
  // As if everything open had been paid for in full, so that value is always this
  // plus what is held times its price. It makes entry prices unnecessary.
  let cash = account.balances[currency]
  let putIn = 0

  for (const { id } of own) {
    const position = account.positions[id]

    cash -= position ? position.qty * position.avgEntry : 0
    held.set(id, (position?.qty ?? 0) + (account.spot[id]?.qty ?? 0))
  }

  const readers = new Map(
    own.map(({ id }) => [
      id,
      createPriceReader(
        candles[id] ?? [],
        journal.fills
          .filter(({ symbol }) => symbol === id)
          .sort((a, b) => a.time - b.time),
        stepMs
      )
    ])
  )
  const undos = [
    ...journal.fills
      .filter(({ symbol }) => SYMBOLS[symbol].quote === currency)
      .map((fill) => ({
        time: fill.time,
        undo() {
          const signedQty = getSignedQty(fill)

          cash += signedQty * fill.price + fill.fee

          if (!isConversion(fill)) {
            held.set(
              fill.symbol,
              roundToDecimals(
                (held.get(fill.symbol) ?? 0) - signedQty,
                SYMBOLS[fill.symbol].qtyDecimals
              )
            )
          }
        }
      })),
    // Bought or sold with another currency.
    ...journal.fills
      .filter(
        (fill) => isConversion(fill) && SYMBOLS[fill.symbol].base === currency
      )
      .map((fill) => ({
        time: fill.time,
        undo() {
          cash -= getSignedQty(fill)
        }
      })),
    ...journal.flows
      .filter((flow) => flow.currency === currency)
      .map(({ amount, time }) => ({
        time,
        undo() {
          cash -= amount
        }
      })),
    ...getMoneyFlows(journal, currency).map(({ amount, time }) => ({
      time,
      undo() {
        putIn -= amount
      }
    }))
  ].sort((a, b) => b.time - a.time)
  const points: ValuePoint[] = []
  let next = 0

  const addPoint = (time: number) => {
    while (next < undos.length && undos[next].time > time) undos[next++].undo()

    let value = cash

    for (const [symbol, qty] of held) {
      if (qty !== 0) value += qty * (readers.get(symbol)?.(time) ?? 0)
    }

    points.push({ time: Math.floor(time / 1000), value, putIn })
  }

  for (
    let time = Math.floor(loadedAt / stepMs) * stepMs;
    time > journal.startedAt;
    time -= stepMs
  ) {
    addPoint(time)
  }

  // Just before the first fill, which can be what the journal starts with.
  addPoint(journal.startedAt - 1)

  return points.reverse()
}

// Money put in or taken out isn't a gain or a loss, so it's left out of the drop.
export function getValueDrawdown(points: ValuePoint[]): number {
  const growth: number[] = []
  let level = 1

  points.forEach(({ putIn, value }, index) => {
    const previous = points.at(index - 1)

    if (index === 0 || !previous) return

    const flow = putIn - previous.putIn
    const before = previous.value + Math.max(flow, 0)
    const after = value + Math.max(-flow, 0)

    if (before > 0) level *= Math.max(after, 0) / before

    growth.push(level)
  })

  return getMaxDrawdown(1, growth)
}
