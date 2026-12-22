import { describe, expect, it } from 'vitest'
import type {
  Candle,
  Comparison,
  ConditionTarget,
  Strategy,
  StrategyCondition,
  StrategyRule
} from '@/types'
import { computeIchimoku, createDefaultSettings } from '@/utils'
import { runBacktest, type BacktestInput } from './backtest.engine'

const DAY = 86_400
const HOUR = 3600
// A Monday.
const START = Date.UTC(2024, 0, 1) / 1000
const MARKET = { priceDecimals: 2, qtyDecimals: 5, minNotional: 5 }

// Each candle opens where the one before closed.
const fromCloses = (closes: number[], step = DAY, start = START): Candle[] =>
  closes.map((close, index) => {
    const open = closes[index - 1] ?? close

    return {
      time: start + index * step,
      open,
      high: Math.max(open, close),
      low: Math.min(open, close),
      close,
      volume: 1
    }
  })

let nextId = 1

const when = (
  comparison: Comparison,
  target: ConditionTarget | number,
  isRequired = true
): StrategyCondition => ({
  id: nextId++,
  isRequired,
  comparison,
  target: typeof target === 'number' ? { type: 'price', price: target } : target
})

type BuyRule = Extract<StrategyRule, { side: 'buy' }>
type SellRule = Extract<StrategyRule, { side: 'sell' }>

const buy = (
  conditions: StrategyCondition[],
  changes: Partial<BuyRule> = {}
): StrategyRule => ({
  id: nextId++,
  side: 'buy',
  conditions,
  minOptional: 0,
  repeat: { type: 'once' },
  size: { type: 'amount', value: 100 },
  ...changes
})

const sell = (
  conditions: StrategyCondition[],
  changes: Partial<SellRule> = {}
): StrategyRule => ({
  id: nextId++,
  side: 'sell',
  conditions,
  minOptional: 0,
  repeat: { type: 'once' },
  size: { type: 'percentOfHolding', value: 100 },
  ...changes
})

const run = (
  closes: number[] | Candle[],
  rules: StrategyRule[],
  changes: Partial<Omit<BacktestInput, 'strategy'>> & Partial<Strategy> = {}
) => {
  const { maxInvested = null, startingBalance = 1000, ...input } = changes
  const candles =
    typeof closes[0] === 'number'
      ? fromCloses(closes as number[])
      : (closes as Candle[])

  return runBacktest({
    series: { timeframe: '1d', candles, larger: {} },
    start: START,
    feeRate: 0,
    slippageRate: 0,
    market: MARKET,
    ...input,
    strategy: { rules, maxInvested, startingBalance }
  })
}

const days = (result: ReturnType<typeof run>, side?: 'buy' | 'sell') =>
  result.trades
    .filter((trade) => !side || trade.side === side)
    .map(({ time }) => (time - START) / DAY)

describe('fills', () => {
  it('fills at the open of the candle after the signal', () => {
    const candles = fromCloses([100, 90, 95, 95])

    candles[2].open = 92

    const result = run(candles, [buy([when('below', 95)])])

    expect(result.trades).toHaveLength(1)
    expect(result.trades[0]).toMatchObject({
      time: START + 2 * DAY,
      price: 92,
      side: 'buy',
      realizedPnl: null
    })
  })

  it('does not fill a signal from the last candle', () => {
    expect(run([100, 100, 90], [buy([when('below', 95)])]).trades).toEqual([])
  })

  it('applies slippage against the trade and charges fees on both sides', () => {
    const result = run(
      [100, 100, 200, 200],
      [
        buy([when('below', 150)], { size: { type: 'amount', value: 505 } }),
        sell([when('above', 150)])
      ],
      { feeRate: 0.01, slippageRate: 0.1 }
    )
    const [bought, sold] = result.trades
    const qty = 4.54545

    expect(bought).toMatchObject({ price: 110, qty })
    expect(bought.fee).toBeCloseTo(qty * 1.1)
    expect(sold).toMatchObject({ price: 180, qty, holdingAfter: 0 })
    expect(sold.realizedPnl).toBeCloseTo(qty * 70 - qty * 1.1 - qty * 1.8)
    expect(result.stats.feesPaid).toBeCloseTo(qty * 2.9)
    expect(result.stats.profit).toBeCloseTo(sold.realizedPnl as number)
  })

  it('keeps the test out of the candles before it', () => {
    const result = run([90, 90, 90, 100, 90], [buy([when('below', 95)])], {
      start: START + 3 * DAY
    })

    expect(result.trades).toEqual([])
    expect(result.candles).toHaveLength(2)
    expect(result.equity).toHaveLength(2)
  })
})

describe('conditions', () => {
  const closes = [100, 90, 100, 80, 100, 70, 100]
  const deep = () => when('below', 75, false)
  const middle = () => when('below', 85, false)

  it('needs every required condition', () => {
    const rules = [buy([when('below', 95), when('below', 85)])]

    expect(days(run(closes, rules))).toEqual([4, 6])
  })

  it('needs enough of the optional ones on top of the required ones', () => {
    const getRules = (minOptional: number) => [
      buy([when('below', 95), middle(), deep()], { minOptional })
    ]

    expect(days(run(closes, getRules(0)))).toEqual([2, 4, 6])
    expect(days(run(closes, getRules(1)))).toEqual([4, 6])
    expect(days(run(closes, getRules(2)))).toEqual([6])
  })

  it('never acts with nothing true, and tells which conditions were', () => {
    const conditions = [middle(), deep()]
    const result = run(closes, [buy(conditions)])

    expect(days(result)).toEqual([4, 6])
    expect(result.trades[0].conditionIds).toEqual([conditions[0].id])
    expect(result.trades[1].conditionIds).toEqual(conditions.map((c) => c.id))
  })

  it('treats separate rules as alternatives', () => {
    const rules = [buy([when('below', 75)]), buy([when('above', 105)])]

    expect(days(run([100, 70, 100, 110, 100], rules))).toEqual([2, 4])
  })

  it('crosses only when the close moves to the other side', () => {
    const prices = [90, 90, 100, 90, 90, 110, 110]

    expect(days(run(prices, [buy([when('crossesBelow', 95)])]))).toEqual([4])
    expect(days(run(prices, [buy([when('crossesAbove', 95)])]))).toEqual([3, 6])
  })

  it('compares with the average buy price only while holding', () => {
    const takeProfit = when('above', { type: 'averageCost', percent: 10 })
    const stop = when('below', { type: 'averageCost', percent: -10 })
    const rules = [
      buy([when('crossesBelow', 100)]),
      sell([takeProfit]),
      sell([stop])
    ]
    const result = run([100, 99, 105, 111, 111, 99, 80, 80], rules)

    expect(days(result, 'buy')).toEqual([2, 6])
    expect(days(result, 'sell')).toEqual([4, 7])
    expect(result.trades[1].conditionIds).toEqual([takeProfit.id])
    expect(result.trades[3].conditionIds).toEqual([stop.id])
  })
})

describe('repeats', () => {
  const dip = [100, 90, 90, 90, 90, 90, 90, 100, 90, 90]

  it('acts once until its conditions stop being true', () => {
    expect(days(run(dip, [buy([when('below', 95)])]))).toEqual([2, 9])
  })

  it('acts again after the chosen number of candles', () => {
    const getDays = (candles: number) =>
      days(
        run(dip, [
          buy([when('below', 95)], { repeat: { type: 'every', candles } })
        ])
      )

    expect(getDays(1)).toEqual([2, 3, 4, 5, 6, 7, 9])
    expect(getDays(3)).toEqual([2, 5, 9])
  })
})

describe('sizes', () => {
  const everyDay = { repeat: { type: 'every', candles: 1 } } as const
  const cost = (result: ReturnType<typeof run>) =>
    result.trades.map(({ price, qty }) => Math.round(price * qty))

  it('buys an amount, a share of the capital or a share of the cash', () => {
    const getCosts = (size: BuyRule['size']) =>
      cost(
        run([10, 10, 10, 10], [buy([when('below', 11)], { size, ...everyDay })])
      )

    expect(getCosts({ type: 'amount', value: 200 })).toEqual([200, 200, 200])
    expect(getCosts({ type: 'percentOfCapital', value: 40 })).toEqual([
      400, 400, 200
    ])
    expect(getCosts({ type: 'percentOfCash', value: 50 })).toEqual([
      500, 250, 125
    ])
  })

  it('stops at the most that can be invested', () => {
    const rules = [
      buy([when('below', 11)], {
        size: { type: 'amount', value: 200 },
        ...everyDay
      })
    ]

    expect(
      cost(run([10, 10, 10, 10, 10], rules, { maxInvested: 300 }))
    ).toEqual([200, 100])
  })

  it('sells part of the holding', () => {
    const rules = [
      buy([when('below', 15)]),
      sell([when('above', 15)], {
        size: { type: 'percentOfHolding', value: 50 },
        ...everyDay
      })
    ]
    const sells = run([10, 10, 20, 20, 20], rules).trades.slice(1)

    expect(sells.map(({ qty }) => qty)).toEqual([5, 2.5])
  })

  it('sells everything when the rest would be too small to sell', () => {
    const rules = [
      buy([when('below', 15)]),
      sell([when('above', 15)], { size: { type: 'quantity', value: 9.9 } })
    ]
    const result = run([10, 10, 20, 20], rules)

    expect(result.trades[1]).toMatchObject({ qty: 10, holdingAfter: 0 })
    expect(result.holding).toEqual({ qty: 0, averagePrice: 0 })
  })

  it('stays ready to buy when there was no money yet', () => {
    const rules = [
      buy([when('below', 100)], { size: { type: 'amount', value: 1000 } }),
      buy([when('below', 95)], { size: { type: 'amount', value: 1000 } }),
      sell([when('above', 100)])
    ]
    const result = run([99, 90, 90, 90], rules)

    expect(days(result)).toEqual([1])
  })
})

describe('buying and selling at once', () => {
  it('sells instead of buying', () => {
    const rules = [
      buy([when('below', 100)], { repeat: { type: 'every', candles: 1 } }),
      sell([when('below', 80)])
    ]
    const result = run([90, 90, 70, 70, 70], rules)

    expect(days(result, 'buy')).toEqual([1, 2])
    expect(days(result, 'sell')).toEqual([3])
  })
})

describe('moving averages', () => {
  const sma = (length: number, timeframe: '1d' | '1h' | '1w' = '1d') =>
    ({ type: 'movingAverage', method: 'sma', length, timeframe }) as const

  it('reports from when an average has a value', () => {
    const condition = when('above', sma(3))
    const never = when('above', sma(50))
    const result = run([1, 2, 3, 4, 5], [buy([condition]), buy([never])])

    expect(days(result)).toEqual([3])
    expect(result.lateConditions).toEqual([
      { conditionId: condition.id, from: START + 2 * DAY },
      { conditionId: never.id, from: null }
    ])
  })

  it('has a value from the start when there are candles before it', () => {
    const result = run([1, 2, 3, 4, 5], [buy([when('above', sma(3))])], {
      start: START + 2 * DAY
    })

    expect(result.lateConditions).toEqual([])
    expect(days(result)).toEqual([3])
  })

  it('uses only finished days when testing hours', () => {
    // Days closing at 100, 100 and 10, seen from the hours of the third day.
    const daily = fromCloses([100, 100, 10])
    const hours = fromCloses(Array(25).fill(50), HOUR, START + 2 * DAY)
    const result = run(hours, [buy([when('above', sma(1))])], {
      start: START + 2 * DAY,
      series: { timeframe: '1h', candles: hours, larger: { '1d': daily } }
    })

    // Known when the last hour of the day closes, and filled an hour later.
    expect(result.trades.map(({ time }) => time)).toEqual([START + 3 * DAY])
  })

  it('leaves out the first week, which may be incomplete', () => {
    const condition = when('above', sma(1, '1w'))
    const result = run(Array(21).fill(10), [buy([condition])])

    // The second week ends with the close of its Sunday.
    expect(result.lateConditions).toEqual([
      { conditionId: condition.id, from: START + 13 * DAY }
    ])
  })
})

describe('other indicators', () => {
  it('compares the price with a Bollinger band', () => {
    // Over two candles the bands are half their distance from the middle, so the
    // lower one is at 75 and the upper one at 125 on the third day.
    const band = (name: 'lower' | 'upper') =>
      when(name === 'lower' ? 'below' : 'above', {
        type: 'bollinger',
        length: 2,
        multiplier: 0.5,
        band: name,
        timeframe: '1d'
      })

    expect(days(run([100, 100, 50, 50], [buy([band('lower')])]))).toEqual([3])
    expect(days(run([100, 100, 150, 150], [buy([band('upper')])]))).toEqual([3])
  })

  it('compares the RSI with a level instead of the price', () => {
    const rsi = (comparison: Comparison, level: number) =>
      when(comparison, { type: 'rsi', length: 2, level, timeframe: '1d' })
    // The RSI is unknown twice, then 100, 100, 33.3, 20 and 63.6.
    const closes = [100, 101, 102, 103, 101, 100, 101.5, 101.5]

    expect(days(run(closes, [buy([rsi('crossesBelow', 60)])]))).toEqual([5])
    expect(days(run(closes, [buy([rsi('below', 30)])]))).toEqual([6])

    const { lateConditions, targetLines } = run(closes, [
      buy([rsi('above', 99)])
    ])

    expect(lateConditions).toEqual([
      { conditionId: expect.any(Number), from: START + 2 * DAY }
    ])
    expect(targetLines[0].values).toEqual(Array(8).fill(99))
    expect(targetLines[0].subject?.slice(0, 4)).toEqual([
      undefined,
      undefined,
      100,
      100
    ])
  })

  it('compares the MACD with its signal line or zero', () => {
    const macd = (comparison: Comparison, line: 'signal' | 'zero') =>
      when(comparison, {
        type: 'macd',
        fastLength: 1,
        slowLength: 2,
        signalLength: 2,
        line,
        timeframe: '1d'
      })
    const closes = [100, 90, 80, 100, 130, 130]

    // Falling at first, so the fast average is lower. Up from the fourth day.
    expect(days(run(closes, [buy([macd('crossesAbove', 'zero')])]))).toEqual([
      4
    ])
    expect(days(run(closes, [buy([macd('crossesAbove', 'signal')])]))).toEqual([
      4
    ])
  })

  it('compares the conversion line of Ichimoku with its base line', () => {
    const rule = buy([
      when('crossesAbove', {
        type: 'ichimokuCross',
        conversionPeriods: 1,
        basePeriods: 3,
        timeframe: '1d'
      })
    ])

    // On the fifth day both are at 85, and on the sixth they are at 100 and 85.
    expect(days(run([100, 90, 80, 70, 100, 100, 100], [rule]))).toEqual([6])
  })

  it('uses the Ichimoku lines as they are drawn at each candle', () => {
    const candles = fromCloses([10, 20, 30, 40, 50, 60])
    const getLine = (
      line: Extract<ConditionTarget, { type: 'ichimoku' }>['line']
    ) =>
      run(candles, [
        buy([
          when('above', {
            type: 'ichimoku',
            conversionPeriods: 1,
            basePeriods: 2,
            laggingPeriods: 3,
            displacement: 3,
            line,
            timeframe: '1d'
          })
        ])
      ]).targetLines[0].values
    const drawn = computeIchimoku(
      {
        ...createDefaultSettings('ichimoku'),
        conversionPeriods: 1,
        basePeriods: 2,
        laggingPeriods: 3,
        displacement: 3
      },
      candles,
      '1d'
    )
    const at = (points: { time: number; value: number }[]) =>
      candles.map(
        ({ time }) => points.find((point) => point.time === time)?.value
      )

    for (const line of [
      'conversion',
      'base',
      'leadingA',
      'leadingB'
    ] as const) {
      expect(getLine(line)).toEqual(at(drawn[line]))
    }

    const a = at(drawn.leadingA)
    const b = at(drawn.leadingB)

    expect(getLine('cloudTop')).toEqual(
      a.map((value, index) =>
        value === undefined || b[index] === undefined
          ? undefined
          : Math.max(value, b[index])
      )
    )
    expect(getLine('lagging')).toEqual([undefined, undefined, 10, 20, 30, 40])
  })
})

describe('lines for the chart', () => {
  it('has one per target, with a value for each tested candle', () => {
    const average: ConditionTarget = {
      type: 'movingAverage',
      method: 'sma',
      length: 2,
      timeframe: '1d'
    }
    const { candles, targetLines } = run(
      fromCloses([10, 20, 30, 40]),
      [
        buy([when('below', average), when('below', 15)]),
        sell([
          when('above', average),
          when('above', { type: 'averageCost', percent: 5 })
        ])
      ],
      { start: START + DAY }
    )

    expect(candles).toHaveLength(3)
    expect(targetLines).toEqual([
      { target: average, values: [15, 25, 35] },
      { target: { type: 'price', price: 15 }, values: [15, 15, 15] }
    ])
  })
})

describe('pivots', () => {
  const pivot = (level: 'P' | 'R1' | 'S3') =>
    ({ type: 'pivot', pivotType: 'fibonacci', period: 'week', level }) as const

  it('uses the levels of the week before', () => {
    // The second week: high 120, low 90, close 105, so P is 105, S3 is 75 and R1 is
    // 105 + 0.382 * 30 = 116.46.
    const candles = fromCloses([
      ...Array(7).fill(100),
      ...[100, 120, 90, 100, 100, 100, 105],
      ...[110, 116, 117, 76, 74, 74, 74]
    ])
    const start = START + 14 * DAY
    const getDays = (comparison: Comparison, level: 'R1' | 'S3') =>
      days(run(candles, [buy([when(comparison, pivot(level))])], { start }))

    expect(getDays('above', 'R1')).toEqual([17])
    expect(getDays('below', 'S3')).toEqual([19])
  })
})

describe('results', () => {
  it('compares with buying everything at the start', () => {
    const result = run([100, 200, 100, 150], [buy([when('above', 1e6)])])

    expect(result.equity.map(({ buyAndHold }) => buyAndHold)).toEqual([
      1000, 2000, 1000, 1500
    ])
    expect(result.stats).toMatchObject({
      returnRate: 0,
      buyAndHoldRate: 0.5,
      buyAndHoldDrawdownRate: 0.5,
      maxDrawdownRate: 0,
      winRate: null,
      profitFactor: null,
      timeInvestedRate: 0
    })
  })

  it('counts wins, losses and time invested', () => {
    const rules = [
      buy([when('crossesBelow', 100)]),
      sell([when('above', { type: 'averageCost', percent: 10 })]),
      sell([when('below', { type: 'averageCost', percent: -40 })])
    ]
    // Bought at 99 and sold at 120, then bought at 90 and sold at 50.
    const result = run([100, 99, 120, 120, 90, 50, 50, 50], rules)

    expect(result.stats).toMatchObject({ buys: 2, sells: 2, winRate: 0.5 })
    expect(result.stats.profitFactor).toBeCloseTo(21 / 99 / (40 / 90), 3)
    expect(result.stats.timeInvestedRate).toBe(2 / 8)
  })
})

// Repeatable random numbers.
function createRandom(seed: number) {
  let state = seed

  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648

    return state / 2_147_483_648
  }
}

function createHours(random: () => number, count: number): Candle[] {
  let price = 100

  return Array.from({ length: count }, (_, index) => {
    const open = price

    price = Math.max(price * (1 + (random() - 0.5) * 0.06), 1)

    return {
      time: START + index * HOUR,
      open,
      high: Math.max(open, price) * (1 + random() * 0.01),
      low: Math.min(open, price) * (1 - random() * 0.01),
      close: price,
      volume: 1
    }
  })
}

const toDays = (hours: Candle[], size = 24): Candle[] =>
  Array.from({ length: Math.floor(hours.length / size) }, (_, index) => {
    const day = hours.slice(index * size, (index + 1) * size)

    return {
      time: day[0].time,
      open: day[0].open,
      high: Math.max(...day.map(({ high }) => high)),
      low: Math.min(...day.map(({ low }) => low)),
      close: day[size - 1].close,
      volume: 1
    }
  })

const everyKind = (): StrategyRule[] => [
  buy(
    [
      when(
        'below',
        { type: 'movingAverage', method: 'sma', length: 5, timeframe: '1d' },
        false
      ),
      when(
        'below',
        { type: 'movingAverage', method: 'ema', length: 2, timeframe: '1w' },
        false
      ),
      when(
        'crossesBelow',
        { type: 'pivot', pivotType: 'fibonacci', period: 'week', level: 'S1' },
        false
      )
    ],
    {
      minOptional: 1,
      size: { type: 'percentOfCash', value: 20 },
      repeat: { type: 'every', candles: 12 }
    }
  ),
  buy([
    when('crossesAbove', {
      type: 'pivot',
      pivotType: 'woodie',
      period: 'day',
      level: 'P'
    })
  ]),
  buy(
    [
      when(
        'below',
        {
          type: 'bollinger',
          length: 6,
          multiplier: 1,
          band: 'lower',
          timeframe: '1h'
        },
        false
      ),
      when(
        'crossesAbove',
        { type: 'rsi', length: 3, level: 40, timeframe: '1d' },
        false
      ),
      when(
        'crossesAbove',
        {
          type: 'macd',
          fastLength: 3,
          slowLength: 6,
          signalLength: 3,
          line: 'signal',
          timeframe: '4h'
        },
        false
      ),
      when(
        'crossesAbove',
        {
          type: 'ichimokuCross',
          conversionPeriods: 3,
          basePeriods: 8,
          timeframe: '1h'
        },
        false
      ),
      when(
        'crossesAbove',
        {
          type: 'ichimoku',
          conversionPeriods: 3,
          basePeriods: 5,
          laggingPeriods: 8,
          displacement: 5,
          line: 'cloudTop',
          timeframe: '1d'
        },
        false
      )
    ],
    { minOptional: 1, size: { type: 'percentOfCash', value: 10 } }
  ),
  sell([when('above', { type: 'averageCost', percent: 4 })], {
    size: { type: 'percentOfHolding', value: 50 }
  }),
  sell([when('below', { type: 'averageCost', percent: -8 })])
]

describe('any prices', () => {
  const start = START + 21 * DAY

  it('never uses a price from after a decision', () => {
    let checked = 0

    for (let seed = 1; seed <= 10; seed++) {
      const random = createRandom(seed)
      const hours = createHours(random, 24 * 60)
      const daily = toDays(hours)
      const rules = everyKind()
      const fourHours = toDays(hours, 4)
      const runWith = (candles: Candle[], days: Candle[], fours: Candle[]) =>
        run(candles, rules, {
          start,
          feeRate: 0.001,
          series: {
            timeframe: '1h',
            candles,
            larger: { '1d': days, '4h': fours }
          }
        })
      const { trades } = runWith(hours, daily, fourHours)

      for (let cutDay = 25; cutDay < 60; cutDay += 5) {
        const cut = START + cutDay * DAY + Math.floor(random() * 24) * HOUR
        // Everything unknown at the cut changes. An open is known once it happens.
        const scramble = (step: number) => (candle: Candle) =>
          candle.time + step <= cut
            ? candle
            : {
                ...candle,
                open: candle.time <= cut ? candle.open : 500 * random() + 1,
                high: 1000,
                low: 0.5,
                close: 500 * random() + 1
              }
        const changed = runWith(
          hours.map(scramble(HOUR)),
          daily.map(scramble(DAY)),
          fourHours.map(scramble(4 * HOUR))
        )
        const isBefore = ({ time }: { time: number }) => time <= cut
        const expected = trades.filter(isBefore)

        expect(changed.trades.filter(isBefore)).toEqual(expected)
        checked += expected.length
      }
    }

    expect(checked).toBeGreaterThan(500)
  })

  it('always accounts for all the money', () => {
    let checked = 0

    for (let seed = 1; seed <= 30; seed++) {
      const hours = createHours(createRandom(seed), 24 * 60)
      const { equity, holding, stats, trades } = run(hours, everyKind(), {
        start,
        feeRate: 0.001,
        slippageRate: 0.0005,
        maxInvested: 600,
        series: {
          timeframe: '1h',
          candles: hours,
          larger: { '1d': toDays(hours), '4h': toDays(hours, 4) }
        }
      })
      const last = trades.at(-1)

      checked += trades.length
      expect(trades.every((t) => t.cashAfter >= 0)).toBe(true)
      expect(trades.every((t) => t.holdingAfter >= 0)).toBe(true)
      expect(trades.every((t) => t.price * t.qty >= 5)).toBe(true)
      expect(holding.qty).toBe(last?.holdingAfter)
      expect(stats.finalEquity).toBeCloseTo(
        (last?.cashAfter ?? 0) + holding.qty * hours[hours.length - 1].close
      )
      expect(stats.finalEquity).toBe(equity.at(-1)?.equity)
      expect(stats.realizedPnl + stats.unrealizedPnl).toBeCloseTo(stats.profit)
    }

    expect(checked).toBeGreaterThan(300)
  })
})
