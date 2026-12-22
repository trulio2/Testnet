import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MarketStreamHandlers } from '@/types'
import MarketRepository from './market.repository'

class FakeSocket {
  static all: FakeSocket[] = []

  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  close = vi.fn()

  constructor(public url: string) {
    FakeSocket.all.push(this)
  }

  sendTrade(price: string) {
    this.onmessage?.({
      data: JSON.stringify({
        stream: 'nvdausdt@aggTrade',
        data: { a: 1, p: price, q: '1', T: 1, m: false }
      })
    })
  }
}

function setup() {
  const handlers = {
    onOpen: vi.fn(),
    onClose: vi.fn(),
    onTrade: vi.fn(),
    onBook: vi.fn(),
    onTicker: vi.fn()
  } satisfies MarketStreamHandlers

  new MarketRepository().openStream('futures', handlers)

  const trades = FakeSocket.all.find(({ url }) =>
    url.includes('@aggTrade')
  ) as FakeSocket
  const others = FakeSocket.all.filter((socket) => socket !== trades)

  return { handlers, trades, others }
}

describe('a feed with several sockets', () => {
  beforeEach(() => {
    FakeSocket.all = []
    vi.stubGlobal('WebSocket', FakeSocket)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('says nothing until all of them are open', () => {
    const { handlers, others, trades } = setup()

    trades.onopen?.()
    trades.sendTrade('100')

    expect(others.length).toBeGreaterThan(0)
    expect(handlers.onOpen).not.toHaveBeenCalled()
    expect(handlers.onTrade).not.toHaveBeenCalled()

    others.forEach((socket) => socket.onopen?.())
    trades.sendTrade('101')

    expect(handlers.onOpen).toHaveBeenCalledTimes(1)
    expect(handlers.onTrade).toHaveBeenCalledTimes(1)
    expect(handlers.onTrade.mock.calls[0][1]).toMatchObject({ price: 101 })
  })

  it('goes down as a whole when one of them closes', () => {
    const { handlers, others, trades } = setup()

    FakeSocket.all.forEach((socket) => socket.onopen?.())
    others[0].onclose?.()
    trades.sendTrade('100')

    expect(handlers.onClose).toHaveBeenCalledTimes(1)
    expect(trades.close).toHaveBeenCalled()
    expect(handlers.onTrade).not.toHaveBeenCalled()
  })
})
