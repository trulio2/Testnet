import {
  useLocale,
  useMoneyFormat,
  usePercentFormat,
  useSymbol
} from '@/modules/services'
import type { Currency, PerformanceSummary, SymbolPerformance } from '@/types'

const getTone = (value: number) =>
  value > 0 ? 'pnl-up' : value < 0 ? 'pnl-down' : ''

function ResultCell({ value }: { value: number }) {
  const { formatSignedMoney } = useMoneyFormat()

  return (
    <td className={`numeric ${getTone(value)}`}>{formatSignedMoney(value)}</td>
  )
}

function SymbolRow({ row }: { row: SymbolPerformance }) {
  const { locale } = useLocale()
  const { config } = useSymbol(row.symbol)
  const { formatMoney } = useMoneyFormat()
  const { formatShare } = usePercentFormat()

  return (
    <tr>
      <td>{config.label}</td>
      <td className="numeric">{row.closedCount.toLocaleString(locale)}</td>
      <td className="numeric">
        {row.closedCount > 0 ? formatShare(row.wins / row.closedCount) : '—'}
      </td>
      <ResultCell value={row.closedResult} />
      <ResultCell value={row.openResult} />
      <td className="numeric">{formatMoney(row.fees)}</td>
      <ResultCell value={row.total} />
    </tr>
  )
}

export default function SymbolResults({
  currency,
  summary
}: {
  currency: Currency
  summary: PerformanceSummary
}) {
  const { t } = useLocale()
  const { formatMoney } = useMoneyFormat()
  const text = (key: string) => t(`components.performance.${key}`)

  return (
    <section className="wallet-panel" aria-label={text('bySymbol')}>
      <header className="performance-header">
        <h2 className="wallet-panel-title">
          {text('bySymbol')} ({currency})
        </h2>
        <p>{text('bySymbolNote')}</p>
      </header>
      {summary.symbols.length === 0 ? (
        <p className="funds-history-empty">{text('noTrades')}</p>
      ) : (
        <div className="funds-history-scroll">
          <table className="funds-history-table performance-table">
            <thead>
              <tr>
                <th>{text('symbol')}</th>
                <th className="numeric">{text('closed')}</th>
                <th className="numeric">{text('winRate')}</th>
                <th className="numeric">{text('closedResult')}</th>
                <th className="numeric">{text('openResult')}</th>
                <th className="numeric">{text('fees')}</th>
                <th className="numeric">{text('total')}</th>
              </tr>
            </thead>
            <tbody>
              {summary.symbols.map((row) => (
                <SymbolRow key={row.symbol} row={row} />
              ))}
              {summary.lossCovered > 0 && (
                <tr>
                  <td colSpan={6}>{text('lossCovered')}</td>
                  <ResultCell value={summary.lossCovered} />
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={5}>{text('total')}</th>
                <td className="numeric">{formatMoney(summary.fees)}</td>
                <ResultCell value={summary.profit} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
