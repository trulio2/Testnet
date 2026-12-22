import { useState } from 'react'
import {
  ClosedTrades,
  PerformanceChart,
  PerformanceStats,
  SymbolResults
} from '@/components'
import { useLocale, usePerformance, useWallet } from '@/modules/services'
import type { Currency } from '@/types'
import '../wallet/Wallet.css'
import './Performance.css'

function Performance() {
  const { t } = useLocale()
  const { currencies, formatDateTime } = useWallet()
  const [currency, setCurrency] = useState<Currency>('USD')
  const performance = usePerformance(currency)

  return (
    <div className="wallet-page">
      <header className="wallet-header">
        <div>
          <h1>{t('pages.performance.title')}</h1>
          <p>
            {t(
              `pages.performance.${performance.isPartial ? 'partial' : 'description'}`,
              { time: formatDateTime(performance.startedAt) }
            )}
          </p>
        </div>
        <div
          className="wallet-segments"
          role="group"
          aria-label={t('components.fundsHistory.currency')}
        >
          {currencies.map((option) => (
            <button
              key={option}
              type="button"
              className={`wallet-segment${option === currency ? ' active' : ''}`}
              aria-pressed={option === currency}
              onClick={() => setCurrency(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </header>
      {performance.isReady ? (
        <>
          <PerformanceStats currency={currency} performance={performance} />
          <PerformanceChart
            key={`chart-${currency}`}
            currency={currency}
            performance={performance}
          />
          <SymbolResults currency={currency} summary={performance.summary} />
          <ClosedTrades
            key={`trades-${currency}`}
            currency={currency}
            trades={performance.trades}
          />
        </>
      ) : (
        <div
          className="spinner"
          role="status"
          aria-label={t('components.performance.loading')}
        />
      )}
    </div>
  )
}

export default Performance
