import {
  useBacktest,
  useHistorySelection,
  useLocale,
  useStrategies,
  useStrategyActions,
  useStrategyProblems,
  useSymbol
} from '@/modules/services'
import NumberField from './NumberField'

export default function BacktestSettings() {
  const { t } = useLocale()
  const { active, slippagePercent } = useStrategies()
  const { problems } = useStrategyProblems()
  const { setSlippagePercent, updateMoney } = useStrategyActions()
  const { symbol } = useHistorySelection()
  const { config } = useSymbol(symbol)
  const { cancel, feeLabel, run, start } = useBacktest()
  const { maxInvested, startingBalance } = active.strategy
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.${key}`, values)

  return (
    <section
      className="history-panel history-form"
      aria-label={text('settings')}
    >
      <h2>{text('settings')}</h2>
      <div key={active.id} className="strategy-money">
        <NumberField
          label={text('startingBalance', { currency: config.quote })}
          isLabelVisible
          value={startingBalance}
          min={1}
          onChange={(value) => updateMoney({ startingBalance: value })}
        />
        <NumberField
          label={text('maxInvested', { currency: config.quote })}
          isLabelVisible
          value={maxInvested}
          min={1}
          placeholder={text('noLimit')}
          onChange={(value) => updateMoney({ maxInvested: value })}
          onClear={() => updateMoney({ maxInvested: null })}
        />
        <NumberField
          label={text('slippage')}
          isLabelVisible
          value={slippagePercent}
          min={0}
          max={10}
          onChange={setSlippagePercent}
        />
      </div>
      <p>{text('feeNote', { fee: feeLabel, symbol: config.label })}</p>
      {run.status === 'running' ? (
        <button type="button" className="history-submit" onClick={cancel}>
          {text('cancel')}
        </button>
      ) : (
        <button
          type="button"
          className="history-submit"
          disabled={problems.length > 0}
          onClick={() => void start()}
        >
          {text('run')}
        </button>
      )}
      {problems.length > 0 && (
        <p className="strategy-problem" role="status">
          {text('fixProblems')}
        </p>
      )}
    </section>
  )
}
