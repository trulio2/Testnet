import type {
  BacktestCosts,
  BacktestResult,
  BacktestTrade,
  EquityPoint,
  LateCondition,
  Strategy,
  TargetLine
} from '@/types'
import {
  applyTrade,
  createPortfolio,
  createRuleStates,
  findSignals,
  getAffordableQty,
  getConditionValues,
  getSlippedPrice,
  getTradeQty,
  isCross,
  markActed,
  type Signal,
  type StrategyMarket
} from './backtest.rules'
import { hasValues, type PriceSeries } from './backtest.series'
import { getStats } from './backtest.stats'

export interface BacktestInput extends BacktestCosts {
  series: PriceSeries
  // When the test starts, in seconds. Earlier candles only feed the indicators.
  start: number
  strategy: Strategy
  market: StrategyMarket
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
  const values = getConditionValues(rules, series)
  const lateConditions: LateCondition[] = []
  const targetLines = new Map<string, TargetLine>()
  const states = createRuleStates(rules)
  const trades: BacktestTrade[] = []
  const equity: EquityPoint[] = []
  const portfolio = createPortfolio(startingBalance)
  let investedCandles = 0

  for (const condition of rules.flatMap((rule) => rule.conditions)) {
    if (condition.target.type === 'averageCost') continue

    const compared = values.get(condition.id)
    const from = candles.findIndex(
      (_, index) =>
        index >= firstIndex &&
        hasValues(compared, index) &&
        (!isCross(condition) || hasValues(compared, index - 1))
    )

    // Conditions can share one, such as a buy above and a sell below an average.
    if (firstIndex !== -1 && compared) {
      const { subject, target } = compared

      targetLines.set(JSON.stringify(condition.target), {
        target: condition.target,
        values: target.slice(firstIndex),
        ...(subject && { subject: subject.slice(firstIndex) })
      })
    }

    if (firstIndex !== -1 && from !== firstIndex) {
      lateConditions.push({
        conditionId: condition.id,
        from: from === -1 ? null : candles[from].time
      })
    }
  }

  // Whether it filled. It can't when there's no money left, or nothing to sell.
  const fill = ({ conditionIds, rule }: Signal, index: number): boolean => {
    const { open, time } = candles[index]
    const price = getSlippedPrice(open, rule.side, slippageRate, market)
    const qty = getTradeQty({
      rule,
      price,
      portfolio,
      strategy,
      market,
      feeRate
    })

    if (qty <= 0) return false

    const fee = qty * price * feeRate
    const realizedPnl = applyTrade(
      portfolio,
      { side: rule.side, qty, price, fee },
      market
    )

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

  const holdPrice = tested[0]
    ? getSlippedPrice(tested[0].open, 'buy', slippageRate, market)
    : 0
  const holdQty = tested[0]
    ? getAffordableQty(startingBalance, holdPrice, feeRate, market)
    : 0
  const holdCash = startingBalance - holdQty * holdPrice * (1 + feeRate)
  let signals: Signal[] = []

  tested.forEach(({ close, time }, offset) => {
    const index = firstIndex + offset

    for (const signal of signals) {
      if (fill(signal, index)) markActed(states, signal.rule.id)
    }

    if (portfolio.qty > 0) investedCandles++

    equity.push({
      time,
      equity: portfolio.cash + portfolio.qty * close,
      buyAndHold: holdCash + holdQty * close
    })
    signals = findSignals({ rules, candles, values, portfolio, states }, index)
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
