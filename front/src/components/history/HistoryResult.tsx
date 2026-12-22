import {
  useHistoryConfig,
  useHistoryLoad,
  useLocale,
  useSymbol
} from '@/modules/services'
import type { Candle, HistoryRequest } from '@/types'
import HistoryChart from './HistoryChart'

// Weekends and holidays can put the first price a few days after the chosen date.
const LATE_START_MS = 7 * 86_400_000

function LoadedHistory({
  request,
  candles
}: {
  request: HistoryRequest
  candles: Candle[]
}) {
  const { locale, t } = useLocale()
  const { formatDate } = useHistoryConfig()
  const { config } = useSymbol(request.symbol)
  const start = candles[0].time * 1000
  const end = candles[candles.length - 1].time * 1000

  return (
    <section
      className="history-panel history-result"
      aria-label={t('components.history.result')}
    >
      <header>
        <h2>
          {config.label} · {request.timeframe}
        </h2>
        <p role="status">
          {t('components.history.loaded', {
            count: candles.length.toLocaleString(locale),
            from: formatDate(start),
            to: formatDate(end),
            source: t(`components.history.sources.${request.source}`)
          })}
        </p>
      </header>
      {start - request.from > LATE_START_MS && (
        <p className="history-warning">
          {t('components.history.startsLate', { date: formatDate(start) })}
        </p>
      )}
      <HistoryChart symbol={request.symbol} candles={candles} />
    </section>
  )
}

export default function HistoryResult() {
  const { t } = useLocale()
  const load = useHistoryLoad()

  if (load.status === 'ready') {
    return <LoadedHistory request={load.request} candles={load.candles} />
  }

  return (
    <section
      className="history-panel history-empty"
      aria-label={t('components.history.result')}
    >
      {load.status === 'idle' && <p>{t('components.history.empty')}</p>}
      {load.status === 'loading' && (
        <div role="status">
          <progress
            value={load.progress.done}
            aria-label={t('components.history.loading')}
          />
          <p>
            {t(
              `components.history.${load.progress.isWaiting ? 'waiting' : 'loading'}`
            )}
          </p>
        </div>
      )}
      {load.status === 'failed' && (
        <p className="history-error" role="alert">
          {t(`components.history.errors.${load.reason}`)}
        </p>
      )}
    </section>
  )
}
