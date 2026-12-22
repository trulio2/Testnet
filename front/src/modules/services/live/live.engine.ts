import type {
  Candle,
  LiveIssue,
  LiveStrategy,
  MarketTarget,
  PlaceOrderResult,
  Portfolio,
  SpotFunds,
  TradeSide
} from '@/types'
import { SYMBOLS, TIMEFRAME_SECONDS } from '@/utils'
import {
  applyTrade,
  findSignals,
  getConditionValues,
  getSlippedPrice,
  getTradeQty,
  markActed,
  type Signal
} from '../backtest/backtest.rules'
import { hasValues, type PriceSeries } from '../backtest/backtest.series'

const MAX_TRADES = 200
// A candle checked later than this fills at the price it would have had, not at a
// price from well after its rules were met.
const LATE_AFTER_MS = 60_000
// Without a newer candle, a finished one may still be missing its last trades.
const SETTLE_MS = 10_000

// How a strategy reaches the account.
export interface LiveBroker {
  getFunds(): SpotFunds
  // What a market order of this size would fill at now.
  getPrice(side: TradeSide, qty: number): number | undefined
  tradeNow(side: TradeSide, qty: number): PlaceOrderResult
  tradePast(
    side: TradeSide,
    qty: number,
    price: number,
    time: number
  ): PlaceOrderResult
}

export interface LiveValue {
  equity: number
  profit: number
  // A rate: 0.1 is 10%.
  returnRate: number
}

export const getStepMs = ({ timeframe }: Pick<LiveStrategy, 'timeframe'>) =>
  TIMEFRAME_SECONDS[timeframe] * 1000

export function getLiveValue(
  { portfolio, stopped, strategy }: LiveStrategy,
  markPrice: number | undefined
): LiveValue {
  const price = stopped?.price ?? markPrice ?? portfolio.averagePrice
  const equity = portfolio.cash + portfolio.qty * price
  const profit = equity - strategy.startingBalance

  return { equity, profit, returnRate: profit / strategy.startingBalance }
}

// Coins the user sold count as sold by the strategy at this price: the money went
// into the account, and its value shouldn't drop as if they were lost.
function takeOutSold(portfolio: Portfolio, held: number, price: number) {
  const missing = portfolio.qty - held

  if (missing <= 0) return false

  const share = held / portfolio.qty

  portfolio.cash += missing * price
  portfolio.qty = held
  portfolio.buyFees *= share

  if (held === 0) portfolio.averagePrice = 0

  return true
}

export function recordTrade(
  run: LiveStrategy,
  trade: Omit<Signal, 'rule'> & {
    ruleId: number
    side: TradeSide
    time: number
    qty: number
    price: number
    fee: number
    isMissed: boolean
  }
): void {
  const realizedPnl = applyTrade(run.portfolio, trade, SYMBOLS[run.symbol])

  run.tradeCount++
  run.issue = null
  run.trades = [
    ...run.trades,
    {
      ...trade,
      id: run.tradeCount,
      time: trade.time / 1000,
      realizedPnl,
      holdingAfter: run.portfolio.qty,
      cashAfter: run.portfolio.cash
    }
  ].slice(-MAX_TRADES)
}

// Acts on a rule at the open of the candle after the one that met it: at market when
// that just happened, or at its past price when it was missed.
function act(
  run: LiveStrategy,
  { conditionIds, rule }: Signal,
  open: number,
  time: number,
  isMissed: boolean,
  broker: LiveBroker
): void {
  const { portfolio, slippageRate, strategy } = run
  const { side } = rule
  const market = SYMBOLS[run.symbol]
  const { sellable, spendable, takerRate } = broker.getFunds()
  const getQty = (
    price: number,
    limits: { spendable?: number; sellable?: number }
  ) =>
    getTradeQty({
      rule,
      price,
      portfolio,
      strategy,
      market,
      feeRate: takerRate,
      ...limits
    })
  const refuse = (reason: LiveIssue['reason']) => {
    run.issue = { side, reason, time }
  }
  const limits = { spendable, sellable }
  const slipped = getSlippedPrice(open, side, slippageRate, market)
  let price: number | undefined = slipped

  if (!isMissed) {
    // The size decides how deep into the book it goes, and that decides the size.
    const best = broker.getPrice(side, 10 ** -market.qtyDecimals)
    const firstQty = best === undefined ? 0 : getQty(best, limits)

    price = firstQty > 0 ? broker.getPrice(side, firstQty) : best
  }

  if (price === undefined) {
    refuse('refused')
    return
  }

  const qty = getQty(price, limits)

  if (qty <= 0) {
    // Having used up its own money is nothing to report.
    if (getQty(price, {}) > 0) refuse(side === 'buy' ? 'noFunds' : 'noCoins')

    return
  }

  const result = isMissed
    ? broker.tradePast(side, qty, price, time)
    : broker.tradeNow(side, qty)

  if (!result.ok || !result.fill) {
    refuse('refused')
    return
  }

  recordTrade(run, {
    ruleId: rule.id,
    conditionIds,
    side,
    time: result.fill.time,
    qty: result.fill.qty,
    price: result.fill.price,
    fee: result.fill.fee,
    isMissed
  })
  markActed(run.states, rule.id)
}

// Checks the rules on every candle that finished since the last time, in order, as a
// backtest would.
export function advanceStrategy(
  run: LiveStrategy,
  series: PriceSeries,
  now: number,
  broker: LiveBroker
): { run: LiveStrategy; missing: MarketTarget[] } {
  const next = structuredClone(run)
  const { rules } = next.strategy
  const { candles } = series
  const stepMs = getStepMs(run)
  const values = getConditionValues(rules, series)
  const getClose = ({ time }: Candle) => time * 1000 + stepMs
  let lastFinished = -1

  for (let index = 0; index < candles.length; index++) {
    const candle = candles[index]
    const closedAt = getClose(candle)
    const following = candles.at(index + 1)

    if (closedAt > now || (!following && now < closedAt + SETTLE_MS)) break

    lastFinished = index

    if (closedAt <= next.checkedUntil) continue

    if (takeOutSold(next.portfolio, broker.getFunds().held, candle.close)) {
      next.issue = { side: 'sell', reason: 'soldByHand', time: closedAt }
    }

    const isMissed =
      now - closedAt > LATE_AFTER_MS ||
      (following !== undefined && getClose(following) <= now)
    const signals = findSignals(
      {
        rules,
        candles,
        values,
        portfolio: next.portfolio,
        states: next.states
      },
      index
    )

    for (const signal of signals) {
      act(
        next,
        signal,
        following?.open ?? candle.close,
        closedAt,
        isMissed,
        broker
      )
    }

    next.checkedUntil = closedAt
  }

  const missing = new Map<string, MarketTarget>()

  for (const { id, target } of rules.flatMap((rule) => rule.conditions)) {
    if (
      target.type !== 'averageCost' &&
      !hasValues(values.get(id), lastFinished)
    ) {
      missing.set(JSON.stringify(target), target)
    }
  }

  return { run: next, missing: [...missing.values()] }
}
