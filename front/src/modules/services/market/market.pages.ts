import type { Candle, IMarketService, SymbolId, Timeframe } from '@/types'
import { mergeCandles, TIMEFRAME_SECONDS } from '@/utils'

const PAGE_SIZE = 1000

// Every candle from then until now, including the one still open.
export async function loadCandlesSince(
  marketService: IMarketService,
  symbol: SymbolId,
  timeframe: Timeframe,
  from: number
): Promise<Candle[]> {
  const pages: Candle[][] = []
  let startTime = from

  for (;;) {
    const page = await marketService.getHistoryCandles(symbol, timeframe, {
      limit: PAGE_SIZE,
      startTime
    })
    const last = page.at(-1)

    pages.push(page)

    if (!last || page.length < PAGE_SIZE) return mergeCandles(pages)

    startTime = (last.time + TIMEFRAME_SECONDS[timeframe]) * 1000
  }
}
