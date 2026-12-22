import { describe, expect, it } from 'vitest'
import type {
  Candle,
  LiveStrategy,
  PlaceOrderResult,
  SpotFunds,
  Strategy,
  StrategyCondition,
  StrategyRule,
  TradeSide
} from '@/types'
import { SYMBOLS } from '@/utils'
import { runBacktest } from '../backtest/backtest.engine'
import { createPortfolio, createRuleStates } from '../backtest/backtest.rules'
import type { PriceSeries } from '../backtest/backtest.series'
import { advanceStrategy, getLiveValue, type LiveBroker } from './live.engine'

const HOUR = 3_600_000
const START = Date.UTC(2026, 0, 5)
const FEE = 0.0005

const fromCloses = (closes: number[], start = START): Candle[] =>
  closes.map((close, index) => {
    const open = closes[index - 1] ?? close

    return {
      time: (start + index * HOUR) / 1000,
      open,
      high: Math.max(open, close),
      low: Math.min(open, close),
      close,
      volume: 1
    }
  })

const toSeries = (candles: Candle[]): PriceSeries => ({
  timeframe: '1h',
  candles,
  larger: {}
})

const below = (id: number, price: number): StrategyCondition => ({
  id,
  isRequired: true,
  comparison: 'below',
  target: { type: 'price', price }
})
const above = (id: number, price: number): StrategyCondition => ({
  ...below(id, price),
  comparison: 'above'
})

const buy = (
  conditions: StrategyCondition[],
  changes: Partial<Extract<StrategyRule, { side: 'buy' }>> = {}
): StrategyRule => ({
  id: 1,
  side: 'buy',
  conditions,
  minOptional: 0,
  repeat: { type: 'once' },
  size: { type: 'amount', value: 500 },
  ...changes
})
const sell = (
  conditions: StrategyCondition[],
  changes: Partial<Extract<StrategyRule, { side: 'sell' }>> = {}
): StrategyRule => ({
  id: 2,
  side: 'sell',
  conditions,
  minOptional: 0,
  repeat: { type: 'once' },
  size: { type: 'percentOfHolding', value: 100 },
  ...changes
})

const createRun = (
  rules: StrategyRule[],
  changes: Partial<LiveStrategy> = {}
): LiveStrategy => {
  const strategy: Strategy = {
    rules,
    startingBalance: 1000,
    maxInvested: null
  }

  return {
    id: 1,
    name: '',
    template: 'blank',
    symbol: 'BTCUSD',
    timeframe: '1h',
    strategy,
    slippageRate: 0,
    startedAt: START,
    checkedUntil: START,
    portfolio: createPortfolio(strategy.startingBalance),
    states: createRuleStates(rules),
    trades: [],
    tradeCount: 0,
    issue: null,
    stopped: null,
    ...changes
  }
}

// An account that fills everything, and notes how it was asked.
function createBroker(funds: Partial<SpotFunds> = {}, livePrice = 100) {
  const calls: string[] = []
  let nextId = 1

  const fill = (
    side: TradeSide,
    qty: number,
    price: number,
    time: number
  ): PlaceOrderResult => ({
    ok: true,
    fill: {
      id: nextId++,
      orderId: 0,
      market: 'spot',
      symbol: 'BTCUSD',
      side,
      qty,
      price,
      liquidity: 'taker',
      fee: qty * price * FEE,
      realizedPnl: 0,
      time
    }
  })
  const broker: LiveBroker = {
    getFunds: () => ({
      held: Infinity,
      sellable: Infinity,
      spendable: Infinity,
      takerRate: FEE,
      ...funds
    }),
    getPrice: () => livePrice,
    tradeNow(side, qty) {
      calls.push('now')

      return fill(side, qty, livePrice, 1)
    },
    tradePast(side, qty, price, time) {
      calls.push('past')

      return fill(side, qty, price, time)
    }
  }

  return { broker, calls }
}

// The same every time, and wild enough to set every rule off.
function randomCloses(count: number, seed: number): number[] {
  const closes: number[] = []
  let state = seed
  let price = 100

  for (let index = 0; index < count; index++) {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    price *= 1 + (state / 2_147_483_648 - 0.5) * 0.06
    closes.push(Number(price.toFixed(2)))
  }

  return closes
}

describe('advanceStrategy', () => {
  it.each([1, 7, 42, 99])(
    'trades exactly like a backtest on the same candles (%s)',
    (seed) => {
      const candles = fromCloses(randomCloses(600, seed), START - 50 * HOUR)
      const average = {
        type: 'movingAverage',
        method: 'sma',
        length: 20,
        timeframe: '1h'
      } as const
      const rules: StrategyRule[] = [
        buy([{ ...below(10, 0), target: average }], {
          repeat: { type: 'every', candles: 5 },
          size: { type: 'percentOfCash', value: 30 }
        }),
        sell(
          [
            {
              ...above(20, 0),
              target: { type: 'averageCost', percent: 3 },
              isRequired: false
            },
            {
              ...below(21, 0),
              target: { type: 'averageCost', percent: -4 },
              isRequired: false
            }
          ],
          { minOptional: 1, size: { type: 'percentOfHolding', value: 60 } }
        ),
        sell(
          [{ ...below(30, 0), comparison: 'crossesBelow', target: average }],
          {
            id: 3,
            size: { type: 'percentOfHolding', value: 50 }
          }
        )
      ]
      const slippageRate = 0.001
      const { broker } = createBroker()
      let run = createRun(rules, { slippageRate })

      // Reopened at uneven moments, and saved in between.
      for (let count = 51; count <= candles.length; count += 37) {
        const isLast = count + 37 > candles.length
        const seen = isLast ? candles : candles.slice(0, count)
        // Late enough that everything counts as missed.
        const now = seen[seen.length - 1].time * 1000 + 2 * 60_000

        run = JSON.parse(
          JSON.stringify(advanceStrategy(run, toSeries(seen), now, broker).run)
        ) as LiveStrategy
      }

      const { holding, trades } = runBacktest({
        series: toSeries(candles),
        start: START / 1000,
        strategy: run.strategy,
        feeRate: FEE,
        slippageRate,
        market: SYMBOLS.BTCUSD
      })

      expect(trades.length).toBeGreaterThan(20)
      expect(run.tradeCount).toBe(trades.length)
      expect(
        run.trades.map(({ isMissed, ...trade }) => (isMissed ? trade : null))
      ).toEqual(trades.slice(-200))
      expect(run.portfolio.qty).toBe(holding.qty)
    }
  )

  describe('when a candle closes', () => {
    const candles = fromCloses([100, 90, 90, 90])
    const rules = [buy([below(10, 95)])]

    it('fills at market when that just happened', () => {
      const { broker, calls } = createBroker({}, 91)
      const { run } = advanceStrategy(
        createRun(rules),
        toSeries(candles.slice(0, 3)),
        START + 2 * HOUR + 2_000,
        broker
      )

      expect(calls).toEqual(['now'])
      expect(run.trades).toMatchObject([
        { side: 'buy', price: 91, isMissed: false }
      ])
      expect(run.checkedUntil).toBe(START + 2 * HOUR)
    })

    it('fills at the open of the next candle when it was missed', () => {
      const { broker, calls } = createBroker({}, 50)
      const { run } = advanceStrategy(
        createRun(rules),
        toSeries(candles.slice(0, 3)),
        START + 2 * HOUR + 10 * 60_000,
        broker
      )

      expect(calls).toEqual(['past'])
      expect(run.trades).toMatchObject([
        { price: 90, time: (START + 2 * HOUR) / 1000, isMissed: true }
      ])
    })

    it('leaves the candle that is still open alone', () => {
      const { broker, calls } = createBroker()
      const { run } = advanceStrategy(
        createRun(rules),
        toSeries(candles.slice(0, 2)),
        START + 2 * HOUR - 1,
        broker
      )

      expect(calls).toEqual([])
      expect(run.checkedUntil).toBe(START + HOUR)
    })

    it('gives the last candle time to settle when none follows it', () => {
      const { broker, calls } = createBroker()
      const check = (now: number) =>
        advanceStrategy(
          createRun(rules),
          toSeries(candles.slice(0, 2)),
          now,
          broker
        ).run.checkedUntil

      expect(check(START + 2 * HOUR + 2_000)).toBe(START + HOUR)
      expect(calls).toEqual([])
      expect(check(START + 2 * HOUR + 11_000)).toBe(START + 2 * HOUR)
      expect(calls).toEqual(['now'])
    })

    it('never checks the same candle twice', () => {
      const { broker } = createBroker()
      const now = START + 2 * HOUR + 2_000
      const series = toSeries(candles.slice(0, 3))
      const first = advanceStrategy(createRun(rules), series, now, broker).run

      expect(advanceStrategy(first, series, now, broker).run).toEqual(first)
    })

    it('leaves the run it was given unchanged', () => {
      const run = createRun(rules)
      const copy = structuredClone(run)

      advanceStrategy(
        run,
        toSeries(candles),
        START + 3 * HOUR,
        createBroker().broker
      )

      expect(run).toEqual(copy)
    })
  })

  describe('with the money and coins of the account', () => {
    const now = START + 2 * HOUR + 2_000
    const dip = toSeries(fromCloses([100, 90, 90]))
    const rise = toSeries(fromCloses([100, 120, 120]))
    const holding = (qty: number) => ({
      portfolio: { cash: 0, qty, averagePrice: 100, buyFees: 1 }
    })

    it('spends no more than the account has free', () => {
      const { run } = advanceStrategy(
        createRun([buy([below(10, 95)])]),
        dip,
        now,
        createBroker({ spendable: 200 }).broker
      )
      const [{ fee, price, qty }] = run.trades

      expect(qty * price + fee).toBeLessThanOrEqual(200)
      expect(qty * price + fee).toBeGreaterThan(199)
    })

    it('says so when there is nothing free, and tries again', () => {
      const rules = [buy([below(10, 95)])]
      const { run } = advanceStrategy(
        createRun(rules),
        dip,
        now,
        createBroker({ spendable: 0 }).broker
      )

      expect(run.trades).toEqual([])
      expect(run.issue).toMatchObject({ side: 'buy', reason: 'noFunds' })

      const later = advanceStrategy(
        run,
        toSeries(fromCloses([100, 90, 90, 90])),
        now + HOUR,
        createBroker().broker
      ).run

      expect(later.trades).toHaveLength(1)
      expect(later.issue).toBeNull()
    })

    it('does not report having spent its own money', () => {
      const { run } = advanceStrategy(
        createRun([buy([below(10, 95)])], {
          portfolio: createPortfolio(0)
        }),
        dip,
        now,
        createBroker().broker
      )

      expect(run.issue).toBeNull()
    })

    it('sells only coins that are not set aside', () => {
      const { run } = advanceStrategy(
        createRun([sell([above(20, 110)])], holding(2)),
        rise,
        now,
        createBroker({ sellable: 1 }).broker
      )

      expect(run.trades[0].qty).toBe(1)
      expect(run.portfolio.qty).toBe(1)
    })

    it('says so when all of them are set aside', () => {
      const { run } = advanceStrategy(
        createRun([sell([above(20, 110)])], holding(2)),
        rise,
        now,
        createBroker({ sellable: 0 }).broker
      )

      expect(run.issue).toMatchObject({ side: 'sell', reason: 'noCoins' })
    })

    it('counts coins sold by hand as sold, so its value stays', () => {
      const { run } = advanceStrategy(
        createRun([buy([below(10, 1)])], holding(2)),
        rise,
        now,
        createBroker({ held: 0.5 }).broker
      )

      expect(run.portfolio).toEqual({
        cash: 150,
        qty: 0.5,
        averagePrice: 100,
        buyFees: 0.25
      })
      expect(run.issue?.reason).toBe('soldByHand')
      expect(getLiveValue(run, 120).equity).toBe(210)
    })

    it('keeps going when an order is refused', () => {
      const { broker } = createBroker()
      const { run } = advanceStrategy(
        createRun([buy([below(10, 95)])]),
        dip,
        now,
        {
          ...broker,
          tradeNow: () => ({ ok: false, reason: 'marketUnavailable' })
        }
      )

      expect(run.issue?.reason).toBe('refused')
      expect(run.portfolio.cash).toBe(1000)
      expect(run.states[1].hasActed).toBe(false)
    })
  })

  it('tells which averages have too few candles', () => {
    const target = {
      type: 'movingAverage',
      method: 'sma',
      length: 50,
      timeframe: '1h'
    } as const
    const { missing } = advanceStrategy(
      createRun([
        buy([
          { ...below(10, 0), target },
          { ...above(11, 0), target },
          below(12, 95)
        ])
      ]),
      toSeries(fromCloses([100, 90, 90])),
      START + 2 * HOUR + 2_000,
      createBroker().broker
    )

    expect(missing).toEqual([target])
  })
})

describe('getLiveValue', () => {
  const run = createRun([], {
    portfolio: { cash: 400, qty: 6, averagePrice: 100, buyFees: 0 }
  })

  it('values the holding at the current price', () => {
    expect(getLiveValue(run, 150)).toEqual({
      equity: 1300,
      profit: 300,
      returnRate: 0.3
    })
  })

  it('stays where it was once stopped', () => {
    expect(
      getLiveValue({ ...run, stopped: { time: 0, price: 110 } }, 500).equity
    ).toBe(1060)
  })
})
