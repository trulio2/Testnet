import { useLocale, useSharedStrategy, useSymbols } from '@/modules/services'
import RuleSummary from './RuleSummary'

// Asks before adding a strategy from a link to the saved ones.
export default function SharedStrategyNotice() {
  const { t } = useLocale()
  const { symbols } = useSymbols()
  const { add, dismiss, isInvalid, label, shared } = useSharedStrategy()
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.share.${key}`, values)

  if (!shared && !isInvalid) return null

  return (
    <section
      className="history-panel strategy-shared"
      aria-label={text('title')}
    >
      <h2>{text('title')}</h2>
      {shared ? (
        <>
          <p>
            {text('received', {
              name: label,
              symbol: symbols.find(({ id }) => id === shared.symbol)?.label,
              timeframe: shared.timeframe
            })}
          </p>
          <RuleSummary rules={shared.strategy.rules} symbol={shared.symbol} />
        </>
      ) : (
        <p className="strategy-problem" role="alert">
          {text('invalid')}
        </p>
      )}
      <div className="strategy-line">
        {shared && (
          <button type="button" className="history-submit" onClick={add}>
            {text('add')}
          </button>
        )}
        <button type="button" className="history-button" onClick={dismiss}>
          {text('dismiss')}
        </button>
      </div>
    </section>
  )
}
