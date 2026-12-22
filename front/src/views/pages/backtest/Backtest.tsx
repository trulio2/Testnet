import { HistoryForm, HistoryResult } from '@/components'
import { useLocale } from '@/modules/services'
import './Backtest.css'

function Backtest() {
  const { t } = useLocale()

  return (
    <div className="backtest-page">
      <header>
        <h1>{t('pages.backtest.title')}</h1>
        <p>{t('pages.backtest.description')}</p>
      </header>
      <div className="backtest-layout">
        <HistoryForm />
        <HistoryResult />
      </div>
    </div>
  )
}

export default Backtest
