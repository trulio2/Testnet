import { describe, expect, it } from 'vitest'
import type {
  Candle,
  Currency,
  Journal,
  MarkPrices,
  OrderRequest,
  PerformancePrices,
  SymbolId,
  TradingAccount
} from '@/types'
import {
  addDeposit,
  createAccount,
  liquidateIfBreached,
  MAX_FILLS,
  submitOrder
} from '../trading/trading.engine'
import {
  createJournal,
  getAccountValue,
  getChartTimeframe,
  getPastValues,
  getSummary,
  getTradedSymbols,
  getTradeResults,
  getValueDrawdown,
  updateJournal
} from './performance.engine'

const HOUR = 3_600_000
const START = Date.UTC(2026, 0, 5)
const SYMBOL_IDS: SymbolId[] = ['BTCUSD', 'NVDAUSD', 'USDBRL']

function trade(
  account: TradingAccount,
  request: Omit<OrderRequest, 'type'>,
  price: number,
  time = START
): TradingAccount {
  const result = submitOrder(account, {
    request: { type: 'market', ...request },
    book: { bids: [{ price, qty: 1e9 }], asks: [{ price, qty: 1e9 }] },
    marks: { [request.symbol]: price },
    time
  })

  if (!result.ok) throw new Error(result.reason)

  return result.account
}

const journalOf = (account: TradingAccount) =>
  updateJournal(createJournal(), account)

const summarize = (
  account: TradingAccount,
  currency: Currency = 'USD',
  marks: MarkPrices = {},
  journal: Journal = journalOf(account)
) =>
  getSummary(
    account,
    journal,
    getTradeResults(account, journal, currency),
    currency,
    marks
  )

const freeAccount = () => {
  const account = createAccount(START)

  account.feeRates.BTCUSD = { maker: 0, taker: 0 }

  return account
}

function createRandom(seed: number) {
  let state = seed

  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648

    return state / 2_147_483_648
  }
}

// Trades at random for a while, noting what the account was really worth each hour.
function simulate(seed: number, hours: number) {
  const random = createRandom(seed)
  const prices: Record<string, number> = {
    BTCUSD: 50_000,
    NVDAUSD: 130,
    USDBRL: 5.5
  }
  const candles: Partial<Record<SymbolId, Candle[]>> = {}
  const values: Record<Currency, number[]> = { USD: [], BRL: [] }
  let account = createAccount(START)
  let journal = journalOf(account)
  let rejected = 0

  for (const symbol of SYMBOL_IDS) account.leverage[symbol] = 50

  for (let hour = 0; hour < hours; hour++) {
    const opens = { ...prices }

    for (let step = 1; step <= 3; step++) {
      const time = START + hour * HOUR + step * 60_000
      const symbol = SYMBOL_IDS[Math.floor(random() * SYMBOL_IDS.length)]
      const price = Number(
        (prices[symbol] * (1 + (random() - 0.5) * 0.05)).toFixed(
          symbol === 'USDBRL' ? 4 : 2
        )
      )

      prices[symbol] = price
      account = liquidateIfBreached(account, symbol, price, prices, time)

      const money = 20_000 + random() * 1_500_000
      const result = submitOrder(account, {
        request: {
          symbol,
          side: random() < 0.5 ? 'buy' : 'sell',
          type: 'market',
          market: random() < 0.5 ? 'spot' : 'margin',
          qty: Number((money / price).toFixed(symbol === 'BTCUSD' ? 3 : 0))
        },
        book: { bids: [{ price, qty: 1e9 }], asks: [{ price, qty: 1e9 }] },
        marks: prices,
        time
      })

      if (result.ok) account = result.account
      else rejected++

      if (random() < 0.05) {
        const deposit = addDeposit(
          account,
          random() < 0.5 ? 'USD' : 'BRL',
          10_000,
          time
        )

        if (deposit.ok) account = deposit.account
      }

      journal = updateJournal(journal, account)
    }

    for (const symbol of SYMBOL_IDS) {
      candles[symbol] = [
        ...(candles[symbol] ?? []),
        {
          time: (START + hour * HOUR) / 1000,
          open: opens[symbol],
          high: prices[symbol],
          low: prices[symbol],
          close: prices[symbol],
          volume: 1
        }
      ]
    }

    values.USD.push(getAccountValue(account, 'USD', prices))
    values.BRL.push(getAccountValue(account, 'BRL', prices))
  }

  const loaded: PerformancePrices = {
    status: 'ready',
    timeframe: '1h',
    loadedAt: START + hours * HOUR,
    candles
  }

  return { account, journal, loaded, prices, rejected, values }
}

const expectClose = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(expected.length)
  actual.forEach((value, index) =>
    expect(value).toBeCloseTo(expected[index], 4)
  )
}

describe('random trading', () => {
  it('gets liquidated, or it would prove less', () => {
    const { flows, fills } = simulate(3, 120).journal

    expect(fills.some(({ isLiquidation }) => isLiquidation)).toBe(true)
    expect(flows.some(({ type }) => type === 'lossCovered')).toBe(true)
    expect(flows.some(({ type }) => type === 'deposit')).toBe(true)
  })

  it.each([3, 11, 58, 204])('adds up (%s)', (seed) => {
    const { account, journal, loaded, prices, values } = simulate(seed, 120)

    expect(journal.isPartial).toBe(false)

    for (const currency of ['USD', 'BRL'] as const) {
      const initial = createAccount().balances[currency]
      const past = getPastValues(account, journal, currency, loaded)
      const summary = summarize(account, currency, prices, journal)
      const [first] = past

      expectClose(
        past.slice(1).map(({ value }) => value),
        values[currency]
      )
      expect(first.value).toBeCloseTo(initial, 4)
      // Profit comes from pairing trades, and this from walking back the balance.
      expect(first.putIn + summary.value - summary.profit).toBeCloseTo(
        initial,
        4
      )
    }
  })
})

describe('getSummary', () => {
  it('takes both fees off a closed trade', () => {
    let account = createAccount(START)

    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 1 }, 1000)
    account = trade(account, { symbol: 'BTCUSD', side: 'sell', qty: 1 }, 1001)

    const summary = summarize(account)

    // One up, but 0.50 in fees each way.
    expect(summary.profit).toBeCloseTo(1 - 0.5 - 0.5005)
    expect(summary).toMatchObject({ closedCount: 1, wins: 0, winRate: 0 })
    expect(summary.fees).toBeCloseTo(1.0005)
  })

  it('leaves the fees of what is still open with it', () => {
    let account = createAccount(START)

    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 4 }, 1000)
    account = trade(account, { symbol: 'BTCUSD', side: 'sell', qty: 1 }, 1100)

    const [row] = summarize(account, 'USD', { BTCUSD: 1200 }).symbols

    expect(row.closedResult).toBeCloseTo(100 - 0.5 - 0.55)
    expect(row.openResult).toBeCloseTo(600 - 1.5)
    expect(row.total).toBeCloseTo(row.closedResult + row.openResult)
  })

  it('splits an order that turns a long into a short', () => {
    let account = freeAccount()

    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 1 }, 1000)
    account = trade(account, { symbol: 'BTCUSD', side: 'sell', qty: 3 }, 1100)
    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 2 }, 1000)

    expect(
      getTradeResults(account, journalOf(account), 'USD').trades
    ).toMatchObject([
      { direction: 'long', qty: 1, result: 100 },
      { direction: 'short', qty: 2, result: 200 }
    ])
  })

  it('works out the averages', () => {
    let account = freeAccount()

    for (const price of [1100, 1300, 950]) {
      account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 1 }, 1000)
      account = trade(
        account,
        { symbol: 'BTCUSD', side: 'sell', qty: 1 },
        price
      )
    }

    expect(summarize(account)).toMatchObject({
      profit: 350,
      profitFactor: 8,
      averageWin: 200,
      averageLoss: -50,
      best: 300,
      worst: -50,
      paidIn: 100_000,
      returnRate: 0.0035
    })
  })

  it('has nothing to say about an unused account', () => {
    expect(summarize(createAccount(START))).toMatchObject({
      profit: 0,
      returnRate: 0,
      winRate: null,
      profitFactor: null,
      symbols: []
    })
  })

  it('counts a deposit as money put in', () => {
    const result = addDeposit(createAccount(START), 'USD', 5_000, START)

    if (!result.ok) throw new Error()

    expect(summarize(result.account)).toMatchObject({
      profit: 0,
      paidIn: 105_000
    })
  })

  it('counts buying USD with BRL as moving money, apart from the fee', () => {
    const account = trade(
      createAccount(START),
      { symbol: 'USDBRL', side: 'buy', qty: 10_000, market: 'spot' },
      5
    )
    const reais = summarize(account, 'BRL', { USDBRL: 6 })

    expect(summarize(account).profit).toBe(0)
    expect(summarize(account).paidIn).toBeCloseTo(110_000)
    expect(reais.profit).toBeCloseTo(-25)
    expect(reais.closedCount).toBe(0)
    // Still everything that was put in, though some of it left again.
    expect(reais.paidIn).toBeCloseTo(500_000)
  })

  it('shows a loss beyond the balance as covered', () => {
    let account = createAccount(START)

    account.leverage.BTCUSD = 50
    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 40 }, 50_000)
    account = liquidateIfBreached(account, 'BTCUSD', 40_000, {}, START)

    const summary = summarize(account)

    expect(summary.lossCovered).toBeGreaterThan(0)
    expect(summary.profit).toBeCloseTo(-100_000)
    expect(
      getTradeResults(account, journalOf(account), 'USD').trades
    ).toMatchObject([{ isLiquidation: true }])
  })
})

describe('updateJournal', () => {
  it('stays the same when nothing was traded', () => {
    const account = createAccount(START)
    const journal = journalOf(account)

    expect(updateJournal(journal, { ...account, openOrders: [] })).toBe(journal)
  })

  it('starts over after a reset', () => {
    const traded = trade(
      createAccount(START),
      { symbol: 'BTCUSD', side: 'buy', qty: 1 },
      1000
    )

    expect(
      updateJournal(journalOf(traded), createAccount(START + HOUR))
    ).toMatchObject({ startedAt: START + HOUR, fills: [], lastId: 2 })
  })

  it('starts over when it is about a newer account', () => {
    const newer = updateJournal(createJournal(), createAccount(START + HOUR))
    const account = trade(
      trade(
        createAccount(START),
        { symbol: 'BTCUSD', side: 'buy', qty: 1 },
        100
      ),
      { symbol: 'BTCUSD', side: 'sell', qty: 1 },
      110,
      START + 2 * HOUR
    )

    expect(updateJournal(newer, account)).toEqual(journalOf(account))
  })

  it('starts at a first trade from before the account, by its clock', () => {
    const fresh = createAccount(START)
    const time = START - 100_000
    const account = trade(
      fresh,
      { symbol: 'BTCUSD', side: 'buy', qty: 1 },
      100,
      time
    )
    const journal = updateJournal(journalOf(fresh), account)

    expect(journal.startedAt).toBe(time)
    expect(updateJournal(journal, account)).toBe(journal)
    expect(journalOf(account).startedAt).toBe(time)

    const deposit = addDeposit(fresh, 'USD', 500, time)

    if (!deposit.ok) throw new Error('No deposit')

    expect(updateJournal(journalOf(fresh), deposit.account).startedAt).toBe(
      time
    )
    expect(journalOf(deposit.account).startedAt).toBe(time)
  })

  it('starts at the oldest fill left when it began late', () => {
    let account = freeAccount()

    account = trade(account, { symbol: 'BTCUSD', side: 'buy', qty: 1 }, 1000)

    for (let index = 0; index < MAX_FILLS; index++) {
      account = trade(
        account,
        { symbol: 'BTCUSD', side: index % 2 ? 'sell' : 'buy', qty: 1 },
        index % 2 ? 1010 : 1000,
        START + (index + 1) * 60_000
      )
    }

    const journal = journalOf(account)
    const { trades } = getTradeResults(account, journal, 'USD')

    expect(journal).toMatchObject({
      isPartial: true,
      startedAt: START + 60_000
    })
    // It knows about the coin bought before that, so each sale still closes one.
    expect(trades).toHaveLength(MAX_FILLS / 2)
    expect(trades.every(({ direction }) => direction === 'long')).toBe(true)
  })
})

describe('the chart', () => {
  it('uses larger candles for longer times', () => {
    const at = (days: number) => getChartTimeframe(0, days * 24 * HOUR)

    expect([0.1, 1, 5, 20, 90, 700].map(at)).toEqual([
      '1m',
      '5m',
      '15m',
      '1h',
      '4h',
      '1d'
    ])
  })

  it('needs prices only for what was held', () => {
    let account = createAccount(START)

    account = trade(
      account,
      { symbol: 'USDBRL', side: 'buy', qty: 100, market: 'spot' },
      5
    )
    account = trade(account, { symbol: 'NVDAUSD', side: 'buy', qty: 1 }, 130)

    expect(getTradedSymbols(account, journalOf(account))).toEqual(['NVDAUSD'])
  })

  it('uses the price of the fill until prices are loaded', () => {
    let account = freeAccount()

    account = trade(
      account,
      { symbol: 'BTCUSD', side: 'buy', qty: 1, market: 'spot' },
      1000,
      START + 1
    )

    const points = getPastValues(account, journalOf(account), 'USD', {
      status: 'loading',
      timeframe: '1h',
      loadedAt: START + 2 * HOUR,
      candles: {}
    })

    expect(points.map(({ value }) => value)).toEqual([
      100_000, 100_000, 100_000
    ])
  })
})

describe('getValueDrawdown', () => {
  const points = (...values: [value: number, putIn: number][]) =>
    values.map(([value, putIn], time) => ({ time, value, putIn }))

  it('finds the largest drop from a high', () => {
    expect(
      getValueDrawdown(
        points([100, 100], [200, 100], [150, 100], [180, 100], [90, 100])
      )
    ).toBeCloseTo(0.55)
  })

  it('does not count money put in or taken out', () => {
    expect(
      getValueDrawdown(points([100, 100], [1100, 1100], [100, 100]))
    ).toBeCloseTo(0)
    // Down by half, hidden by a deposit of the same amount.
    expect(
      getValueDrawdown(points([100, 100], [50, 100], [100, 150]))
    ).toBeCloseTo(0.5)
  })

  it('never goes past everything', () => {
    expect(getValueDrawdown(points([100, 100], [0, 100], [500, 600]))).toBe(1)
  })
})
