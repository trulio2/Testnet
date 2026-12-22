import type {
  Candle,
  FetchHistoryOptions,
  IHistoryRepository,
  Timeframe
} from '@/types'
import { HISTORY_PAGE_SIZE } from '@/utils'
import HistoryError from './history.error'

const BASE_URL = 'https://api.twelvedata.com'

const INTERVALS: Record<Timeframe, string> = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '1h': '1h',
  '4h': '4h',
  '1d': '1day'
}

interface TwelveDataValue {
  datetime: string
  open: string
  high: string
  low: string
  close: string
  // Missing for gold.
  volume?: string
}

interface TwelveDataResponse {
  status: 'ok' | 'error'
  code?: number
  message?: string
  values?: TwelveDataValue[]
}

function toDateTime(time: number): string {
  return new Date(time).toISOString().slice(0, 19).replace('T', ' ')
}

// Daily values only carry the trading day, which becomes midnight UTC as on Binance.
function toCandle(value: TwelveDataValue): Candle {
  const [date, time = '00:00:00'] = value.datetime.split(' ')

  return {
    time: Date.parse(`${date}T${time}Z`) / 1000,
    open: Number(value.open),
    high: Number(value.high),
    low: Number(value.low),
    close: Number(value.close),
    volume: Number(value.volume ?? 0)
  }
}

function toError({ code, message = '' }: TwelveDataResponse): HistoryError {
  if (code === 401) return new HistoryError('invalidKey')
  if (code === 403) return new HistoryError('planLimit')

  if (code === 429) {
    return new HistoryError(
      /for the day/i.test(message) ? 'dailyLimit' : 'minuteLimit'
    )
  }

  // Also how it answers for a symbol the key's plan doesn't include.
  if (code === 404) {
    return new HistoryError(
      /plan|grow|pro\b/i.test(message) ? 'planLimit' : 'noData'
    )
  }

  return new HistoryError('unavailable')
}

export default class HistoryRepository implements IHistoryRepository {
  // The key goes in a header so it never shows up in an address.
  public async fetchPage(
    historySymbol: string,
    timeframe: Timeframe,
    { apiKey, from, to, signal }: FetchHistoryOptions
  ): Promise<Candle[]> {
    const response = await fetch(
      `${BASE_URL}/time_series?${new URLSearchParams({
        symbol: historySymbol,
        interval: INTERVALS[timeframe],
        start_date: toDateTime(from),
        end_date: toDateTime(to),
        outputsize: String(HISTORY_PAGE_SIZE),
        order: 'ASC',
        timezone: 'UTC',
        adjust: 'splits'
      })}`,
      { headers: { Authorization: `apikey ${apiKey}` }, signal }
    )
    const body = (await response.json()) as TwelveDataResponse

    if (body.values) return body.values.map(toCandle)
    if (/no data is available/i.test(body.message ?? '')) return []

    throw toError(body)
  }
}
