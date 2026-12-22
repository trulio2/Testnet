import type {
  BacktestCosts,
  BacktestResult,
  BacktestTrade,
  BuySize,
  Comparison,
  EquityPoint,
  LateCondition,
  SellSize,
  Strategy,
  StrategyCondition,
  StrategyRule,
  SymbolConfig,
  TargetLine
} from '@/types'
import { roundToDecimals } from '@/utils'
import { getTargetValues, type PriceSeries } from './backtest.series'
import { getStats } from './backtest.stats'

export interface BacktestInput extends BacktestCosts {
  series: PriceSeries
  // When the test starts, in seconds. Earlier candles only feed the indicators.
  start: number
  strategy: Strategy
  market: Pick<SymbolConfig, 'priceDecimals' | 'qtyDecimals' | 'minNotional'>
}

interface Portfolio {
  cash: number
  qty: number
  averagePrice: number
  // Paid for what is still held.
  buyFees: number
}

interface Signal {
  rule: StrategyRule
  conditionIds: number[]
}

interface RuleState {
  // Acted since its conditions last became true.
  hasActed: boolean
  actedAt: number
}

type ConditionValues = Map<number, (number | undefined)[]>

// Keeps 0.3 / 0.1 at 3 instead of 2.
const FLOAT_MARGIN = 1e-9

function floorToDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals

  return Math.floor(value * factor + FLOAT_MARGIN) / factor
}

function compare(
  comparison: Comparison,
  close: number,
  target: number | undefined,
  previousClose: number | undefined,
  previousTarget: number | undefined
): boolean {
  if (target === undefined) return false
  if (comparison === 'below') return close < target
  if (comparison === 'above') return close > target
  if (previousClose === undefined || previousTarget === undefined) return false

  return comparison === 'crossesBelow'
    ? previousClose >= previousTarget && close < target
    : previousClose <= previousTarget && close > target
}

const isCross = ({ comparison }: StrategyCondition) =>
  comparison === 'crossesBelow' || comparison === 'crossesAbove'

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
  { minNotional, qtyDecimals }: BacktestInput['market']
): number {
  const wanted =
    size.type === 'quantity' ? size.value : (held * size.value) / 100
  const qty = Math.min(floorToDecimals(wanted, qtyDecimals), held)
  const isRestTooSmall = (held - qty) * price < minNotional

  // Too little to ever sell by itself goes along with the rest.
  if (qty > 0 && isRestTooSmall) return held

  return qty * price < minNotional ? 0 : qty
}

// Runs a strategy over past candles. Rules are checked when a candle closes and fill
// at the open of the next one, so nothing is ever decided with a price from later.
export function runBacktest({
  feeRate,
  market,
  series,
  slippageRate,
  start,
  strategy
}: BacktestInput): BacktestResult {
  const { candles } = series
  const { rules, startingBalance } = strategy
  const firstIndex = candles.findIndex(({ time }) => time >= start)
  const tested = firstIndex === -1 ? [] : candles.slice(firstIndex)
  const values: ConditionValues = new Map()
  const lateConditions: LateCondition[] = []
  const targetLines = new Map<string, TargetLine>()
  const states = new Map<number, RuleState>(
    rules.map(({ id }) => [id, { hasActed: false, actedAt: 0 }])
  )
  const trades: BacktestTrade[] = []
  const equity: EquityPoint[] = []
  const portfolio: Portfolio = {
    cash: startingBalance,
    qty: 0,
    averagePrice: 0,
    buyFees: 0
  }
  let investedCandles = 0

  const getFillPrice = (open: number, side: StrategyRule['side']) =>
    roundToDecimals(
      open * (side === 'buy' ? 1 + slippageRate : 1 - slippageRate),
      market.priceDecimals
    )
  const getAffordableQty = (budget: number, price: number) => {
    const qty = floorToDecimals(
      budget / (price * (1 + feeRate)),
      market.qtyDecimals
    )

    return qty * price < market.minNotional ? 0 : qty
  }

  for (const condition of rules.flatMap((rule) => rule.conditions)) {
    if (condition.target.type === 'averageCost') continue

    const targets = getTargetValues(condition.target, series)
    const from = targets.findIndex(
      (value, index) =>
        index >= firstIndex &&
        value !== undefined &&
        (!isCross(condition) || targets[index - 1] !== undefined)
    )

    values.set(condition.id, targets)

    // Conditions can share one, such as a buy above and a sell below an average.
    if (firstIndex !== -1) {
      targetLines.set(JSON.stringify(condition.target), {
        target: condition.target,
        values: targets.slice(firstIndex)
      })
    }

    if (firstIndex !== -1 && from !== firstIndex) {
      lateConditions.push({
        conditionId: condition.id,
        from: from === -1 ? null : candles[from].time
      })
    }
  }

  const isMetAt = (index: number) => (condition: StrategyCondition) => {
    const { comparison, id, target } = condition
    const close = candles[index].close
    const previousClose = candles[index - 1]?.close

    if (target.type === 'averageCost') {
      const price =
        portfolio.qty > 0
          ? portfolio.averagePrice * (1 + target.percent / 100)
          : undefined

      return compare(comparison, close, price, previousClose, price)
    }

    const targets = values.get(id)

    return compare(
      comparison,
      close,
      targets?.[index],
      previousClose,
      targets?.[index - 1]
    )
  }

  // Whether it filled. It can't when there's no money left, or nothing to sell.
  const fill = ({ conditionIds, rule }: Signal, index: number): boolean => {
    const { open, time } = candles[index]
    const price = getFillPrice(open, rule.side)
    const qty =
      rule.side === 'buy'
        ? getAffordableQty(getBudget(rule.size, portfolio, strategy), price)
        : getSellQty(rule.size, portfolio.qty, price, market)

    if (qty <= 0) return false

    const fee = qty * price * feeRate
    const heldQty = portfolio.qty
    let realizedPnl: number | null = null

    if (rule.side === 'buy') {
      portfolio.averagePrice =
        (heldQty * portfolio.averagePrice + qty * price) / (heldQty + qty)
      portfolio.qty = roundToDecimals(heldQty + qty, market.qtyDecimals)
      portfolio.buyFees += fee
      portfolio.cash = Math.max(portfolio.cash - qty * price - fee, 0)
    } else {
      const buyFees = portfolio.buyFees * (qty / heldQty)

      realizedPnl = qty * (price - portfolio.averagePrice) - fee - buyFees
      portfolio.qty = roundToDecimals(heldQty - qty, market.qtyDecimals)
      portfolio.buyFees -= buyFees
      portfolio.cash += qty * price - fee

      if (portfolio.qty === 0) portfolio.averagePrice = 0
    }

    trades.push({
      id: trades.length + 1,
      ruleId: rule.id,
      conditionIds,
      side: rule.side,
      time,
      price,
      qty,
      fee,
      realizedPnl,
      holdingAfter: portfolio.qty,
      cashAfter: portfolio.cash
    })

    return true
  }

  const getSignals = (index: number): Signal[] => {
    const isMet = isMetAt(index)
    const signals: Signal[] = []
    let isSellMet = false

    for (const rule of rules) {
      const state = states.get(rule.id) as RuleState
      const conditionIds = matchRule(rule, isMet)

      if (!conditionIds) {
        state.hasActed = false
        continue
      }

      if (rule.side === 'sell') isSellMet = true

      const canRepeat =
        rule.repeat.type === 'every' &&
        index - state.actedAt >= rule.repeat.candles

      if (!state.hasActed || canRepeat) signals.push({ rule, conditionIds })
    }

    // Buying what another rule says to sell would only go back and forth.
    return isSellMet
      ? signals.filter(({ rule }) => rule.side === 'sell')
      : signals
  }

  const holdPrice = tested[0] ? getFillPrice(tested[0].open, 'buy') : 0
  const holdQty = tested[0] ? getAffordableQty(startingBalance, holdPrice) : 0
  const holdCash = startingBalance - holdQty * holdPrice * (1 + feeRate)
  let signals: Signal[] = []

  tested.forEach(({ close, time }, offset) => {
    const index = firstIndex + offset

    for (const signal of signals) {
      // A rule that couldn't act yet stays ready until it can.
      if (fill(signal, index)) {
        states.set(signal.rule.id, { hasActed: true, actedAt: index - 1 })
      }
    }

    if (portfolio.qty > 0) investedCandles++

    equity.push({
      time,
      equity: portfolio.cash + portfolio.qty * close,
      buyAndHold: holdCash + holdQty * close
    })
    signals = getSignals(index)
  })

  const lastClose = tested.at(-1)?.close ?? 0

  return {
    candles: tested,
    targetLines: [...targetLines.values()],
    trades,
    equity,
    stats: getStats({
      startingBalance,
      trades,
      equity,
      unrealizedPnl:
        portfolio.qty * (lastClose - portfolio.averagePrice) -
        portfolio.buyFees,
      investedCandles
    }),
    holding: { qty: portfolio.qty, averagePrice: portfolio.averagePrice },
    lateConditions
  }
}
