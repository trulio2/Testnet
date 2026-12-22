import type {
  BuySize,
  Candle,
  Comparison,
  Portfolio,
  RuleStates,
  SellSize,
  Strategy,
  StrategyCondition,
  StrategyRule,
  SymbolConfig,
  TradeSide
} from '@/types'
import { roundToDecimals } from '@/utils'
import {
  type ComparedValues,
  getComparedValues,
  type PriceSeries
} from './backtest.series'

// What a strategy decides and what it does to its money, shared by backtests and
// strategies running live so both always do the same.

export type StrategyMarket = Pick<
  SymbolConfig,
  'priceDecimals' | 'qtyDecimals' | 'minNotional'
>

export interface Signal {
  rule: StrategyRule
  conditionIds: number[]
}

export type ConditionValues = Map<number, ComparedValues>

interface RuleInput {
  rules: StrategyRule[]
  candles: Candle[]
  values: ConditionValues
  portfolio: Portfolio
  states: RuleStates
}

interface TradeSizeInput {
  rule: StrategyRule
  price: number
  portfolio: Portfolio
  strategy: Strategy
  market: StrategyMarket
  feeRate: number
  // What the account allows, when the money and holdings aren't only the strategy's.
  spendable?: number
  sellable?: number
}

// Keeps 0.3 / 0.1 at 3 instead of 2.
const FLOAT_MARGIN = 1e-9

function floorToDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals

  return Math.floor(value * factor + FLOAT_MARGIN) / factor
}

export const createPortfolio = (cash: number): Portfolio => ({
  cash,
  qty: 0,
  averagePrice: 0,
  buyFees: 0
})

export const createRuleStates = (rules: StrategyRule[]): RuleStates =>
  Object.fromEntries(
    rules.map(({ id }) => [id, { hasActed: false, candlesSince: 0 }])
  )

function compare(
  comparison: Comparison,
  value: number | undefined,
  target: number | undefined,
  previousValue: number | undefined,
  previousTarget: number | undefined
): boolean {
  if (value === undefined || target === undefined) return false
  if (comparison === 'below') return value < target
  if (comparison === 'above') return value > target
  if (previousValue === undefined || previousTarget === undefined) return false

  return comparison === 'crossesBelow'
    ? previousValue >= previousTarget && value < target
    : previousValue <= previousTarget && value > target
}

export const isCross = ({ comparison }: StrategyCondition) =>
  comparison === 'crossesBelow' || comparison === 'crossesAbove'

// What each condition compares at every candle. The average buy price is left out,
// because it depends on what was traded.
export function getConditionValues(
  rules: StrategyRule[],
  series: PriceSeries
): ConditionValues {
  const values: ConditionValues = new Map()

  for (const { id, target } of rules.flatMap((rule) => rule.conditions)) {
    if (target.type !== 'averageCost') {
      values.set(id, getComparedValues(target, series))
    }
  }

  return values
}

// The true conditions of a rule, or null when they aren't enough for it to act.
function matchRule(
  { conditions, minOptional }: StrategyRule,
  isMet: (condition: StrategyCondition) => boolean
): number[] | null {
  const met = conditions.filter(isMet)
  const metOptional = met.filter(({ isRequired }) => !isRequired)

  if (met.length === 0 || metOptional.length < minOptional) return null
  if (conditions.some((item) => item.isRequired && !met.includes(item))) {
    return null
  }

  return met.map(({ id }) => id)
}

// The rules to act on once this candle has closed. Every candle has to go through
// here in order, because it also keeps track of which rules already acted.
export function findSignals(
  { candles, portfolio, rules, states, values }: RuleInput,
  index: number
): Signal[] {
  const { close } = candles[index]
  const previousClose = candles[index - 1]?.close
  const signals: Signal[] = []
  let isSellMet = false

  const isMet = ({ comparison, id, target }: StrategyCondition) => {
    if (target.type === 'averageCost') {
      const price =
        portfolio.qty > 0
          ? portfolio.averagePrice * (1 + target.percent / 100)
          : undefined

      return compare(comparison, close, price, previousClose, price)
    }

    const compared = values.get(id)
    const subject = compared?.subject

    return compare(
      comparison,
      subject ? subject[index] : close,
      compared?.target[index],
      subject ? subject[index - 1] : previousClose,
      compared?.target[index - 1]
    )
  }

  for (const rule of rules) {
    const state = states[rule.id]
    const conditionIds = matchRule(rule, isMet)

    state.candlesSince++

    if (!conditionIds) {
      state.hasActed = false
      continue
    }

    if (rule.side === 'sell') isSellMet = true

    const canRepeat =
      rule.repeat.type === 'every' && state.candlesSince >= rule.repeat.candles

    if (!state.hasActed || canRepeat) signals.push({ rule, conditionIds })
  }

  // Buying what another rule says to sell would only go back and forth.
  return isSellMet
    ? signals.filter(({ rule }) => rule.side === 'sell')
    : signals
}

// Only for a rule that traded. One that couldn't stays ready until it can.
export function markActed(states: RuleStates, ruleId: number): void {
  states[ruleId] = { hasActed: true, candlesSince: 0 }
}

// Slippage always works against the trade.
export function getSlippedPrice(
  price: number,
  side: TradeSide,
  slippageRate: number,
  { priceDecimals }: StrategyMarket
): number {
  return roundToDecimals(
    price * (side === 'buy' ? 1 + slippageRate : 1 - slippageRate),
    priceDecimals
  )
}

export function getAffordableQty(
  budget: number,
  price: number,
  feeRate: number,
  { minNotional, qtyDecimals }: StrategyMarket
): number {
  const qty = floorToDecimals(budget / (price * (1 + feeRate)), qtyDecimals)

  return qty * price < minNotional ? 0 : qty
}

function getBudget(
  size: BuySize,
  { averagePrice, cash, qty }: Portfolio,
  { maxInvested, startingBalance }: Strategy
): number {
  const wanted =
    size.type === 'amount'
      ? size.value
      : ((size.type === 'percentOfCash' ? cash : startingBalance) *
          size.value) /
        100
  const room =
    maxInvested === null ? Infinity : maxInvested - qty * averagePrice

  return Math.min(wanted, cash, room)
}

function getSellQty(
  size: SellSize,
  held: number,
  price: number,
  { minNotional, qtyDecimals }: StrategyMarket
): number {
  const wanted =
    size.type === 'quantity' ? size.value : (held * size.value) / 100
  const qty = Math.min(floorToDecimals(wanted, qtyDecimals), held)
  const isRestTooSmall = (held - qty) * price < minNotional

  // Too little to ever sell by itself goes along with the rest.
  if (qty > 0 && isRestTooSmall) return held

  return qty * price < minNotional ? 0 : qty
}

// Zero when there's no money left, or nothing to sell.
export function getTradeQty({
  feeRate,
  market,
  portfolio,
  price,
  rule,
  sellable = Infinity,
  spendable = Infinity,
  strategy
}: TradeSizeInput): number {
  return rule.side === 'buy'
    ? getAffordableQty(
        Math.min(getBudget(rule.size, portfolio, strategy), spendable),
        price,
        feeRate,
        market
      )
    : getSellQty(rule.size, Math.min(portfolio.qty, sellable), price, market)
}

// Changes the portfolio, and returns what a sell made after the fees of both sides.
export function applyTrade(
  portfolio: Portfolio,
  trade: { side: TradeSide; qty: number; price: number; fee: number },
  { qtyDecimals }: StrategyMarket
): number | null {
  const { fee, price, qty, side } = trade
  const heldQty = portfolio.qty

  if (side === 'buy') {
    portfolio.averagePrice =
      (heldQty * portfolio.averagePrice + qty * price) / (heldQty + qty)
    portfolio.qty = roundToDecimals(heldQty + qty, qtyDecimals)
    portfolio.buyFees += fee
    portfolio.cash = Math.max(portfolio.cash - qty * price - fee, 0)

    return null
  }

  const buyFees = portfolio.buyFees * (qty / heldQty)
  const realizedPnl = qty * (price - portfolio.averagePrice) - fee - buyFees

  portfolio.qty = roundToDecimals(heldQty - qty, qtyDecimals)
  portfolio.buyFees -= buyFees
  portfolio.cash += qty * price - fee

  if (portfolio.qty === 0) portfolio.averagePrice = 0

  return realizedPnl
}
