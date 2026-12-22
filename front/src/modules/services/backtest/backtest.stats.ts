import type { BacktestStats, BacktestTrade, EquityPoint } from '@/types'

interface StatsInput {
  startingBalance: number
  trades: BacktestTrade[]
  equity: EquityPoint[]
  unrealizedPnl: number
  investedCandles: number
}

// The largest fall from a high, as a share of that high.
export function getMaxDrawdown(start: number, values: number[]): number {
  let peak = start
  let drawdown = 0

  for (const value of values) {
    peak = Math.max(peak, value)
    drawdown = Math.max(drawdown, (peak - value) / peak)
  }

  return drawdown
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

export function getStats({
  startingBalance,
  trades,
  equity,
  unrealizedPnl,
  investedCandles
}: StatsInput): BacktestStats {
  const last = equity.at(-1)
  const finalEquity = last?.equity ?? startingBalance
  const finalBuyAndHold = last?.buyAndHold ?? startingBalance
  const results = trades.flatMap(({ realizedPnl }) => realizedPnl ?? [])
  const won = sum(results.filter((result) => result > 0))
  const lost = -sum(results.filter((result) => result < 0))
  const getRate = (value: number) => value / startingBalance - 1

  return {
    startingBalance,
    finalEquity,
    profit: finalEquity - startingBalance,
    returnRate: getRate(finalEquity),
    buyAndHoldRate: getRate(finalBuyAndHold),
    maxDrawdownRate: getMaxDrawdown(
      startingBalance,
      equity.map((point) => point.equity)
    ),
    buyAndHoldDrawdownRate: getMaxDrawdown(
      startingBalance,
      equity.map((point) => point.buyAndHold)
    ),
    realizedPnl: sum(results),
    unrealizedPnl,
    feesPaid: sum(trades.map(({ fee }) => fee)),
    buys: trades.length - results.length,
    sells: results.length,
    winRate:
      results.length > 0
        ? results.filter((result) => result > 0).length / results.length
        : null,
    profitFactor: lost > 0 ? won / lost : null,
    timeInvestedRate: equity.length > 0 ? investedCandles / equity.length : 0
  }
}
