import { describe, expect, it } from 'vitest'
import type {
  Order,
  OrderBook,
  OrderRequest,
  SymbolId,
  TradingAccount
} from '@/types'
import {
  applyPriceMove,
  createAccount,
  getAccountSummary,
  getSpendable,
  getSpotHoldingView,
  matchRestingOrders,
  submitOrder,
  TAKER_FEE_RATE
} from './trading.engine'

const NOW = 1_000

const bookAround = (bid: number, ask: number, qty = 1_000): OrderBook => ({
  bids: [{ price: bid, qty }],
  asks: [{ price: ask, qty }]
})

function submit(
  account: TradingAccount,
  request: Partial<OrderRequest>,
  book = bookAround(99, 101)
) {
  return submitOrder(account, {
    request: {
      symbol: 'BTCUSD',
      side: 'buy',
      type: 'market',
      qty: 1,
      ...request
    },
    book,
    marks: { BTCUSD: 100 },
    time: NOW
  })
}

function place(
  account: TradingAccount,
  request: Partial<OrderRequest>,
  book?: OrderBook
) {
  const result = submit(account, request, book)

  if (!result.ok) throw new Error(`rejected: ${result.reason}`)

  return result.account
}

const getReason = (
  account: TradingAccount,
  request: Partial<OrderRequest>,
  book?: OrderBook
) => {
  const result = submit(account, request, book)

  return result.ok ? null : result.reason
}

const long = (qty = 1) => place(createAccount(), { qty }, bookAround(100, 100))
const short = (qty = 1) =>
  place(createAccount(), { side: 'sell', qty }, bookAround(100, 100))

// One trade at a price, the way the live feed reports it.
const tradeAt = (account: TradingAccount, price: number, book?: OrderBook) =>
  matchRestingOrders(
    account,
    'BTCUSD',
    { low: price, high: price },
    NOW + 1,
    book
  )

const move = (
  account: TradingAccount,
  from: number,
  to: number,
  isPath = false,
  symbol: SymbolId = 'BTCUSD'
) =>
  applyPriceMove(
    account,
    symbol,
    { from, to, time: NOW + 1, isPath },
    { [symbol]: to }
  )

const withUsd = (account: TradingAccount, usd: number): TradingAccount => ({
  ...account,
  balances: { ...account.balances, USD: usd }
})

describe('stop orders', () => {
  const sellStop = { side: 'sell', type: 'stop', price: 95 } as const
  const buyStop = { side: 'buy', type: 'stop', price: 105 } as const

  it('waits instead of filling', () => {
    const account = place(createAccount(), sellStop)

    expect(account.fills).toEqual([])
    expect(account.openOrders).toMatchObject([
      { side: 'sell', price: 95, isStop: true }
    ])
  })

  it.each([
    ['a sell above the bid', { ...sellStop, price: 99.5 }],
    ['a sell at the bid', { ...sellStop, price: 99 }],
    ['a buy below the ask', { ...buyStop, price: 100.5 }],
    ['a buy at the ask', { ...buyStop, price: 101 }]
  ])('refuses %s', (_, request) => {
    expect(getReason(createAccount(), request)).toBe('stopWrongSide')
  })

  it.each([NaN, 0, -5])('refuses a price of %s', (price) => {
    expect(getReason(createAccount(), { ...sellStop, price })).toBe(
      'invalidPrice'
    )
  })

  it('is left alone until the price reaches it', () => {
    const account = place(place(createAccount(), sellStop), buyStop)

    expect(tradeAt(account, 95.1)).toBe(account)
    expect(tradeAt(account, 104.9)).toBe(account)
  })

  it('sells into the bids as a taker', () => {
    const account = tradeAt(
      place(createAccount(), sellStop),
      95,
      bookAround(94.8, 95.2)
    )

    expect(account.openOrders).toEqual([])
    expect(account.fills[0]).toMatchObject({
      side: 'sell',
      price: 94.8,
      liquidity: 'taker',
      isStop: true
    })
    expect(account.fills[0].fee).toBeCloseTo(94.8 * TAKER_FEE_RATE)
  })

  it('buys from the asks', () => {
    const account = tradeAt(
      place(createAccount(), buyStop),
      105,
      bookAround(104.8, 105.3)
    )

    expect(account.fills[0]).toMatchObject({ side: 'buy', price: 105.3 })
  })

  it('never fills better than the trade that set it off, if the book is behind', () => {
    const late = bookAround(99, 101)

    expect(
      tradeAt(place(createAccount(), sellStop), 90, late).fills[0].price
    ).toBe(90)
    expect(
      tradeAt(place(createAccount(), buyStop), 110, late).fills[0].price
    ).toBe(110)
  })

  it('goes off when the whole book has moved past it without a trade', () => {
    const account = place(createAccount(), sellStop)
    const crossing = (bid: number, ask: number) =>
      matchRestingOrders(
        account,
        'BTCUSD',
        { low: ask, high: bid },
        NOW,
        bookAround(bid, ask)
      )

    expect(crossing(94, 96)).toBe(account)
    expect(crossing(93, 94).fills[0].price).toBe(93)
  })

  it('needs margin when it could open a position', () => {
    const { usedMargin } = getAccountSummary(
      place(createAccount(), { ...buyStop, qty: 2 }),
      'USD',
      {}
    )

    expect(usedMargin).toBe(210)
    expect(getReason(withUsd(createAccount(), 100), buyStop)).toBe(
      'insufficientMargin'
    )
  })

  describe('on a price move', () => {
    it('fills where the price landed when it jumped', () => {
      const { events } = move(place(createAccount(), sellStop), 100, 90)

      expect(events).toMatchObject([{ kind: 'fill', price: 90, isStop: true }])
    })

    it('fills at its own price when the price passed through it', () => {
      const { events } = move(place(createAccount(), sellStop), 100, 90, true)

      expect(events).toMatchObject([{ price: 95 }])
    })

    it('fills at the start of a path that begins past it', () => {
      const { events } = move(place(createAccount(), buyStop), 108, 112, true)

      expect(events).toMatchObject([{ price: 108 }])
    })

    it('goes off before a liquidation further away', () => {
      const account = place(withUsd(long(), 10), {
        ...sellStop,
        isReduceOnly: true
      })
      const { account: after, events } = move(account, 100, 80, true)

      expect(events).toMatchObject([{ kind: 'fill', price: 95 }])
      expect(after.liquidationNotices).toEqual([])
    })

    it('is cancelled by a liquidation that comes first', () => {
      const account = place(
        withUsd(long(), 10),
        { ...sellStop, price: 85, isReduceOnly: true },
        bookAround(99, 101)
      )
      const { account: after, events } = move(account, 100, 80, true)

      expect(events).toMatchObject([
        { kind: 'liquidation', cancelledOrders: 1 }
      ])
      expect(after.openOrders).toEqual([])
    })

    it('never leaves a negative balance', () => {
      const account = place(withUsd(long(), 10), {
        ...sellStop,
        isReduceOnly: true
      })
      const { account: after } = move(account, 100, 60)

      expect(after.balances.USD).toBe(0)
      expect(after.ledger[0].type).toBe('lossCovered')
    })
  })
})

describe('reduce only', () => {
  const close = { side: 'sell', isReduceOnly: true } as const

  it('is refused with nothing to reduce', () => {
    expect(getReason(createAccount(), close)).toBe('nothingToReduce')
    expect(getReason(short(), close)).toBe('nothingToReduce')
  })

  it('closes no more than the position', () => {
    const account = place(long(2), { ...close, qty: 5 })

    expect(account.positions.BTCUSD).toBeUndefined()
    expect(account.fills[0].qty).toBe(2)
  })

  it('needs no margin, however many there are', () => {
    const before = getAccountSummary(long(), 'USD', {}).usedMargin
    const account = place(
      place(long(), { ...close, type: 'limit', price: 120 }),
      { ...close, type: 'stop', price: 90 }
    )

    expect(getAccountSummary(account, 'USD', {}).usedMargin).toBe(before)
  })

  it('closes only what is left when the position has shrunk', () => {
    const stop = place(long(3), {
      ...close,
      type: 'stop',
      price: 95,
      qty: 3
    })
    const account = tradeAt(place(stop, { side: 'sell', qty: 1 }), 95)

    expect(account.fills[0].qty).toBe(2)
    expect(account.positions.BTCUSD).toBeUndefined()
  })

  it.each([
    ['closed', 1],
    ['turned around', 3]
  ])('is cancelled when the position is %s', (_, qty) => {
    const account = place(
      place(long(), { ...close, type: 'stop', price: 95 }),
      { side: 'sell', qty }
    )

    expect(account.openOrders).toEqual([])
  })

  it('leaves other orders and symbols alone when a position closes', () => {
    const nvda = place(
      createAccount(),
      { symbol: 'NVDAUSD' },
      bookAround(100, 100)
    )
    const both = place(
      { ...long(), positions: { ...long().positions, ...nvda.positions } },
      { ...close, symbol: 'NVDAUSD', type: 'stop', price: 95 }
    )
    const account = place(place(both, { type: 'limit', price: 90 }), {
      side: 'sell'
    })

    expect(account.openOrders.map(({ symbol }) => symbol)).toEqual([
      'NVDAUSD',
      'BTCUSD'
    ])
  })

  it('cancels a stop when a limit order closes the position first', () => {
    const account = place(
      place(long(), { ...close, type: 'stop', price: 95 }),
      { ...close, type: 'limit', price: 110 }
    )
    const after = tradeAt(account, 110)

    expect(after.openOrders).toEqual([])
    expect(after.positions.BTCUSD).toBeUndefined()
  })

  it('does not reopen a position when one jump reaches two of them', () => {
    const twoStops = place(
      place(long(), { ...close, type: 'stop', price: 95 }),
      { ...close, type: 'stop', price: 94 }
    )

    for (const account of [
      tradeAt(twoStops, 90),
      move(twoStops, 100, 90).account
    ]) {
      expect(account.positions.BTCUSD).toBeUndefined()
      expect(account.openOrders).toEqual([])
      expect(account.fills).toHaveLength(2)
    }
  })
})

describe('stop loss and take profit', () => {
  const exits = { stopLoss: 90, takeProfit: 120 }
  const exitsOf = (account: TradingAccount) =>
    account.openOrders.map(({ side, qty, price, isStop }: Order) => ({
      side,
      qty,
      price,
      isStop: isStop === true
    }))

  it('is placed as soon as a market order fills', () => {
    const account = place(createAccount(), { qty: 2, exits })

    expect(exitsOf(account)).toEqual([
      { side: 'sell', qty: 2, price: 90, isStop: true },
      { side: 'sell', qty: 2, price: 120, isStop: false }
    ])
    expect(new Set(account.openOrders.map(({ id }) => id)).size).toBe(2)
    expect(account.openOrders.every(({ id }) => id < account.nextId)).toBe(true)
  })

  it('works the other way around for a short', () => {
    const account = place(createAccount(), {
      side: 'sell',
      exits: { stopLoss: 110, takeProfit: 80 }
    })

    expect(exitsOf(account)).toEqual([
      { side: 'buy', qty: 1, price: 110, isStop: true },
      { side: 'buy', qty: 1, price: 80, isStop: false }
    ])
  })

  it('can have only one of the two', () => {
    expect(
      exitsOf(place(createAccount(), { exits: { stopLoss: 90 } }))
    ).toHaveLength(1)
    expect(
      exitsOf(place(createAccount(), { exits: { takeProfit: 120 } }))
    ).toHaveLength(1)
    expect(exitsOf(place(createAccount(), { exits: {} }))).toEqual([])
  })

  it('waits for a limit order to fill', () => {
    const waiting = place(createAccount(), { type: 'limit', price: 95, exits })

    expect(waiting.openOrders).toHaveLength(1)
    expect(exitsOf(tradeAt(waiting, 95))).toHaveLength(2)
  })

  it.each([
    ['take profit', 120, 120],
    ['stop loss', 90, 90]
  ])('cancels the other one when the %s fills', (_, price, filledAt) => {
    const account = tradeAt(place(createAccount(), { exits }), price)

    expect(account.openOrders).toEqual([])
    expect(account.positions.BTCUSD).toBeUndefined()
    expect(account.fills[0].price).toBe(filledAt)
  })

  it('keeps the exits of each order apart', () => {
    const first = place(createAccount(), { exits })
    const both = place(first, {
      qty: 2,
      exits: { stopLoss: 80, takeProfit: 130 }
    })
    const account = tradeAt(both, 120)

    expect(account.positions.BTCUSD?.qty).toBe(2)
    expect(exitsOf(account)).toEqual([
      { side: 'sell', qty: 2, price: 80, isStop: true },
      { side: 'sell', qty: 2, price: 130, isStop: false }
    ])
  })

  it('covers only what is open after turning a position around', () => {
    const account = place(long(1), {
      side: 'sell',
      qty: 3,
      exits: { stopLoss: 110, takeProfit: 80 }
    })

    expect(account.positions.BTCUSD?.qty).toBe(-2)
    expect(exitsOf(account).map(({ qty }) => qty)).toEqual([2, 2])
  })

  it('is refused on an order that only closes a position', () => {
    expect(
      getReason(long(2), {
        side: 'sell',
        exits: { stopLoss: 110, takeProfit: 80 }
      })
    ).toBe('exitsNotOpening')
  })

  it.each([
    ['above the entry of a buy', 'buy', 105],
    ['above the price a buy could be closed at', 'buy', 100],
    ['below the entry of a sell', 'sell', 95],
    ['that is not a number', 'buy', NaN],
    ['of zero', 'buy', 0]
  ] as const)('refuses a stop loss %s', (_, side, stopLoss) => {
    expect(getReason(createAccount(), { side, exits: { stopLoss } })).toBe(
      'invalidStopLoss'
    )
  })

  it.each([
    ['below the entry of a buy', 'buy', 100],
    ['above the entry of a sell', 'sell', 100],
    ['that is not a number', 'buy', NaN]
  ] as const)('refuses a take profit %s', (_, side, takeProfit) => {
    expect(getReason(createAccount(), { side, exits: { takeProfit } })).toBe(
      'invalidTakeProfit'
    )
  })

  it('checks a resting order against its own price, not the market', () => {
    const request = { type: 'limit', price: 80 } as const

    expect(
      getReason(createAccount(), { ...request, exits: { stopLoss: 90 } })
    ).toBe('invalidStopLoss')
    expect(
      getReason(createAccount(), { ...request, exits: { takeProfit: 90 } })
    ).toBeNull()
  })

  it('can follow a stop order through one move', () => {
    const account = place(createAccount(), {
      type: 'stop',
      price: 105,
      exits: { stopLoss: 95, takeProfit: 110 }
    })
    const { account: after, events } = move(account, 100, 115, true)

    expect(events).toMatchObject([
      { side: 'buy', price: 105 },
      { side: 'sell', price: 110 }
    ])
    expect(after.openOrders).toEqual([])
  })

  it('does not close at a loss when a jump fills the entry past the target', () => {
    const account = place(createAccount(), {
      type: 'stop',
      price: 105,
      exits: { takeProfit: 110 }
    })
    const { events } = move(account, 100, 115)

    expect(events).toMatchObject([
      { side: 'buy', price: 115 },
      { side: 'sell', price: 115 }
    ])
  })
})

describe('spot stops', () => {
  const spot = { market: 'spot', type: 'stop' } as const
  const withBtc = () =>
    place(createAccount(), { market: 'spot', qty: 2 }, bookAround(100, 100))

  it('sets the coins aside and sells them', () => {
    const account = place(withBtc(), {
      ...spot,
      side: 'sell',
      price: 95,
      qty: 2
    })

    expect(getSpotHoldingView(account, 'BTCUSD').availableQty).toBe(0)

    const sold = tradeAt(account, 95, bookAround(94, 96))

    expect(sold.spot.BTCUSD).toBeUndefined()
    expect(sold.fills[0]).toMatchObject({
      market: 'spot',
      price: 94,
      isStop: true
    })
  })

  it('sets the money aside with the taker fee', () => {
    const account = place(withUsd(createAccount(), 1_000), {
      ...spot,
      price: 105,
      qty: 2
    })

    expect(getSpendable(account, 'USD', {})).toBeCloseTo(
      1_000 - 210 * (1 + TAKER_FEE_RATE)
    )
  })

  it('buys everything when it fills at its price', () => {
    const cost = 210 * (1 + TAKER_FEE_RATE)
    const account = place(withUsd(createAccount(), cost), {
      ...spot,
      price: 105,
      qty: 2
    })

    expect(tradeAt(account, 105).spot.BTCUSD?.qty).toBe(2)
  })

  it('buys only what the balance covers after a jump', () => {
    const account = place(withUsd(createAccount(), 220), {
      ...spot,
      price: 105,
      qty: 2
    })
    const { account: after, events } = move(account, 100, 150)

    expect(after.balances.USD).toBeGreaterThanOrEqual(0)
    expect(after.balances.USD).toBeLessThan(1)
    expect(events).toMatchObject([{ qty: after.spot.BTCUSD?.qty, price: 150 }])
  })

  it('leaves the money of other orders alone', () => {
    const waiting = place(withUsd(createAccount(), 320), {
      market: 'spot',
      type: 'limit',
      price: 50,
      qty: 2
    })
    const { account } = move(
      place(waiting, { ...spot, price: 105, qty: 2 }),
      100,
      200
    )

    expect(account.balances.USD).toBeGreaterThanOrEqual(100)
  })
})
