import {
  BacktestComparison,
  BacktestSettings,
  BacktestSummary,
  HistoryForm,
  HistoryResult,
  SharedStrategyNotice,
  StrategyBuilder
} from '@/components'
import { useHistoryLoad, useLocale } from '@/modules/services'
import './Backtest.css'

function Backtest() {
  const { t } = useLocale()
  const { status } = useHistoryLoad()

  return (
    <div className="backtest-page">
      <header>
        <h1>{t('pages.backtest.title')}</h1>
        <p>{t('pages.backtest.description')}</p>
      </header>
      <SharedStrategyNotice />
      <div className="backtest-layout">
        <div className="backtest-column">
          <HistoryForm />
          <BacktestSettings />
        </div>
        <div className="backtest-column">
          <StrategyBuilder />
          <BacktestSummary />
          <BacktestComparison />
          {status !== 'idle' && <HistoryResult />}
        </div>
      </div>
    </div>
  )
}

export default Backtest
