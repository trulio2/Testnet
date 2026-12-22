import { useState } from 'react'
import {
  useHistorySelection,
  useLocale,
  useMoneyFormat,
  useStartLive,
  useStrategies,
  useStrategyProblems,
  useSymbol
} from '@/modules/services'
import type { StartLiveResult } from '@/types'

export default function StartLive() {
  const { t } = useLocale()
  const { active } = useStrategies()
  const { problems } = useStrategyProblems()
  const { symbol, timeframe } = useHistorySelection()
  const { config } = useSymbol(symbol)
  const { formatMoney } = useMoneyFormat()
  const start = useStartLive()
  const values = {
    symbol: config.label,
    timeframe,
    quote: config.quote,
    money: `${formatMoney(active.strategy.startingBalance)} ${config.quote}`
  }
  const version = JSON.stringify([active, symbol, timeframe])
  const [answer, setAnswer] = useState<{
    version: string
    result: StartLiveResult
  } | null>(null)
  // An answer is about exactly what was started.
  const result = answer?.version === version ? answer.result : null

  return (
    <section
      className="history-panel history-form"
      aria-label={t('components.live.start')}
    >
      <h2>{t('components.live.start')}</h2>
      <p>{t('components.live.startNote', values)}</p>
      <button
        type="button"
        className="history-submit"
        disabled={problems.length > 0}
        onClick={() => setAnswer({ version, result: start() })}
      >
        {t('components.live.startButton')}
      </button>
      {result && (
        <p className={result.ok ? undefined : 'strategy-problem'} role="status">
          {t(
            `components.live.${result.ok ? 'started' : `startFailures.${result.reason}`}`,
            values
          )}
        </p>
      )}
    </section>
  )
}
