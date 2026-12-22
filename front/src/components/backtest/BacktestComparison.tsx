import {
  useBacktest,
  useHistoryConfig,
  useLocale,
  useMoneyFormat,
  usePastRuns,
  useStrategyOptions,
  useSymbol
} from '@/modules/services'
import RuleSummary from './RuleSummary'

const getTone = (value: number) =>
  value > 0 ? 'pnl-up' : value < 0 ? 'pnl-down' : ''

function RunRow({
  feeLabel,
  label,
  run,
  slippageLabel
}: ReturnType<typeof usePastRuns>['runs'][number]) {
  const { locale, t } = useLocale()
  const { formatDate } = useHistoryConfig()
  const { formatMoney } = useMoneyFormat()
  const { maxNameLength } = useStrategyOptions()
  const { open, remove } = usePastRuns()
  const { config, end, start, stats } = run
  const { request, strategy } = config
  const { config: market, formatPercent } = useSymbol(request.symbol)
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.comparison.${key}`, values)
  const percent = (rate: number) => `${formatPercent(rate * 100)}%`
  const share = (rate: number) => percent(rate).replace('+', '')
  const money = (value: number) => `${formatMoney(value)} ${market.quote}`
  const difference = stats.returnRate - stats.buyAndHoldRate

  return (
    <tr>
      <th scope="row">
        <details>
          <summary>{label}</summary>
          <RuleSummary rules={strategy.rules} symbol={request.symbol} />
          <p>
            {text('settings', {
              money: money(strategy.startingBalance),
              fee: feeLabel,
              slippage: slippageLabel,
              paid: money(stats.feesPaid)
            })}{' '}
            {strategy.maxInvested !== null &&
              text('maxInvested', { money: money(strategy.maxInvested) })}
          </p>
        </details>
        <div>
          {market.label} · {request.timeframe} ·{' '}
          {t(`components.history.sources.${request.source}`)}
        </div>
        <div>
          {formatDate(start * 1000)} – {formatDate(end * 1000)}
        </div>
      </th>
      <td className={`numeric ${getTone(stats.returnRate)}`}>
        {percent(stats.returnRate)}
      </td>
      <td className={`numeric ${getTone(difference)}`}>
        {percent(difference)}
      </td>
      <td className="numeric">{share(stats.maxDrawdownRate)}</td>
      <td className="numeric">
        {stats.winRate === null ? '—' : share(stats.winRate)}
      </td>
      <td className="numeric">
        {(stats.buys + stats.sells).toLocaleString(locale)}
      </td>
      <td>
        <div className="backtest-run-actions">
          <button
            type="button"
            className="history-button"
            title={text('openNote')}
            onClick={() => {
              open(
                run.id,
                t('components.backtest.copyName', { name: label }).slice(
                  0,
                  maxNameLength
                )
              )
              // What it changed is at the top of the page.
              window.scrollTo(0, 0)
            }}
          >
            {text('open')}
          </button>
          <button
            type="button"
            className="strategy-remove"
            aria-label={text('remove', { name: label })}
            title={text('remove', { name: label })}
            onClick={() => remove(run.id)}
          >
            ×
          </button>
        </div>
      </td>
    </tr>
  )
}

export default function BacktestComparison() {
  const { t } = useLocale()
  const { run, startAll } = useBacktest()
  const { clear, leftOut, readyCount, runs } = usePastRuns()
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.comparison.${key}`, values)

  return (
    <section
      className="history-panel backtest-comparison"
      aria-label={text('title')}
    >
      <header>
        <h2>{text('title')}</h2>
        <div className="strategy-line">
          <button
            type="button"
            className="history-button"
            disabled={run.status === 'running' || readyCount < 2}
            onClick={() => void startAll()}
          >
            {text('runAll', { count: readyCount })}
          </button>
          {runs.length > 0 && (
            <button type="button" className="history-button" onClick={clear}>
              {text('clear')}
            </button>
          )}
        </div>
      </header>
      {readyCount < 2 && <p>{text('needsTwo')}</p>}
      {leftOut.length > 0 && (
        <p className="strategy-problem">
          {text('leftOut', { names: leftOut.join(', ') })}
        </p>
      )}
      {runs.length === 0 ? (
        <p>{text('empty')}</p>
      ) : (
        <div className="backtest-trades-scroll">
          <table>
            <thead>
              <tr>
                <th>{text('strategy')}</th>
                <th className="numeric">{text('return')}</th>
                <th className="numeric">{text('versusHold')}</th>
                <th className="numeric">{text('drawdown')}</th>
                <th className="numeric">{text('winRate')}</th>
                <th className="numeric">{text('trades')}</th>
                <th>
                  <span className="visually-hidden">{text('actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((item) => (
                <RunRow key={item.run.id} {...item} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {runs.length > 1 && <p>{text('note')}</p>}
    </section>
  )
}
