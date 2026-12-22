import type { FormEvent } from 'react'
import {
  useHistoryActions,
  useHistoryConfig,
  useHistoryLoad,
  useHistorySelection,
  useLocale,
  useSymbols
} from '@/modules/services'
import type { SymbolId, Timeframe } from '@/types'
import HistoryKeyForm from './HistoryKeyForm'

export default function HistoryForm() {
  const { t } = useLocale()
  const { symbols } = useSymbols()
  const { getSources, timeframes, years } = useHistoryConfig()
  const selection = useHistorySelection()
  const load = useHistoryLoad()
  const {
    cancelLoad,
    load: loadHistory,
    selectLastYears,
    updateSelection
  } = useHistoryActions()
  const sources = getSources(selection.symbol)
  const isLoading = load.status === 'loading'

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void loadHistory()
  }

  return (
    <section
      className="history-panel history-form"
      aria-label={t('components.history.title')}
    >
      <h2>{t('components.history.title')}</h2>
      <form id="history-form" onSubmit={handleSubmit}>
        <label className="history-field">
          <span>{t('components.history.symbol')}</span>
          <select
            value={selection.symbol}
            onChange={(event) =>
              updateSelection({ symbol: event.target.value as SymbolId })
            }
          >
            {symbols.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="history-field">
          <span>{t('components.history.timeframe')}</span>
          <select
            value={selection.timeframe}
            onChange={(event) =>
              updateSelection({ timeframe: event.target.value as Timeframe })
            }
          >
            {timeframes.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="history-field">
          <span>{t('components.history.from')}</span>
          <input
            type="date"
            required
            value={selection.from}
            onChange={(event) => updateSelection({ from: event.target.value })}
          />
        </label>
        <label className="history-field">
          <span>{t('components.history.to')}</span>
          <input
            type="date"
            required
            value={selection.to}
            onChange={(event) => updateSelection({ to: event.target.value })}
          />
        </label>
        <div
          className="history-options"
          role="group"
          aria-label={t('components.history.period')}
        >
          {years.map((count) => (
            <button
              key={count}
              type="button"
              className="history-button"
              onClick={() => selectLastYears(count)}
            >
              {t('components.history.years', { count })}
            </button>
          ))}
        </div>
      </form>
      {sources.length > 1 && (
        <>
          <div
            className="history-options"
            role="group"
            aria-label={t('components.history.source')}
          >
            {sources.map((source) => (
              <button
                key={source}
                type="button"
                className={`history-button${source === selection.source ? ' active' : ''}`}
                aria-pressed={source === selection.source}
                onClick={() => updateSelection({ source })}
              >
                {t(`components.history.sources.${source}`)}
              </button>
            ))}
          </div>
          <p>{t(`components.history.sourceNotes.${selection.source}`)}</p>
          {selection.source === 'twelveData' && <HistoryKeyForm />}
        </>
      )}
      {isLoading ? (
        <button type="button" className="history-button" onClick={cancelLoad}>
          {t('components.history.cancel')}
        </button>
      ) : (
        <button type="submit" form="history-form" className="history-button">
          {t('components.history.load')}
        </button>
      )}
    </section>
  )
}
