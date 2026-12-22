import { afterEach, describe, expect, it, vi } from 'vitest'
import HistoryRepository from './history.repository'

const FROM = Date.UTC(2020, 0, 2)
const TO = Date.UTC(2020, 0, 4)

function respond(body: unknown) {
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    void url
    void init

    return { json: async () => body }
  })

  vi.stubGlobal('fetch', fetch)

  return fetch
}

const fetchPage = () =>
  new HistoryRepository().fetchPage('XAU/USD', '1d', {
    apiKey: 'secret-key',
    from: FROM,
    to: TO
  })

const value = { open: '1', high: '3', low: '0.5', close: '2' }

describe('HistoryRepository', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks for the range, with the key in a header and not the address', async () => {
    const fetch = respond({ status: 'ok', values: [] })

    await fetchPage()

    const [url, init] = fetch.mock.calls[0]
    const params = new URL(url).searchParams

    expect(Object.fromEntries(params)).toMatchObject({
      symbol: 'XAU/USD',
      interval: '1day',
      start_date: '2020-01-02 00:00:00',
      end_date: '2020-01-04 00:00:00',
      timezone: 'UTC'
    })
    expect(url).not.toContain('secret-key')
    expect(init.headers).toEqual({ Authorization: 'apikey secret-key' })
  })

  it('reads days and times as UTC, and a missing volume as none', async () => {
    respond({
      status: 'ok',
      values: [
        { ...value, datetime: '2020-01-02' },
        { ...value, datetime: '2020-01-02 14:30:00', volume: '7' }
      ]
    })

    expect(await fetchPage()).toEqual([
      { time: FROM / 1000, open: 1, high: 3, low: 0.5, close: 2, volume: 0 },
      {
        time: FROM / 1000 + 14.5 * 3600,
        open: 1,
        high: 3,
        low: 0.5,
        close: 2,
        volume: 7
      }
    ])
  })

  it('returns nothing for dates without prices', async () => {
    respond({
      status: 'error',
      code: 400,
      message: 'No data is available on the specified dates.'
    })

    expect(await fetchPage()).toEqual([])
  })

  it.each([
    [401, 'apikey parameter is incorrect', 'invalidKey'],
    [403, 'not available on your plan', 'planLimit'],
    [404, 'This symbol is available starting with Grow', 'planLimit'],
    [404, 'symbol not found', 'noData'],
    [
      429,
      'You have run out of API credits for the current minute',
      'minuteLimit'
    ],
    [429, 'You have run out of API credits for the day', 'dailyLimit'],
    [500, 'internal error', 'unavailable']
  ])('turns error %i "%s" into %s', async (code, message, reason) => {
    respond({ status: 'error', code, message })

    await expect(fetchPage()).rejects.toMatchObject({ reason })
  })
})
