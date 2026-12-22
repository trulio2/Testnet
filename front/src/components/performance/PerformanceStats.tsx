import type { ReactNode } from 'react'
import { useLocale, useMoneyFormat, usePercentFormat } from '@/modules/services'
import type { Currency, Performance } from '@/types'

const getTone = (value: number) =>
  value > 0 ? 'pnl-up' : value < 0 ? 'pnl-down' : ''

function Stat({
  label,
  value,
  tone,
  children
}: {
  label: string
  value: string
  tone?: string
  children?: ReactNode
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong className={tone}>{value}</strong>
        {children && <span>{children}</span>}
      </dd>
    </div>
  )
}

export default function PerformanceStats({
  currency,
  performance: { maxDrawdown, summary }
}: {
  currency: Currency
  performance: Performance
}) {
  const { locale, t } = useLocale()
  const { formatMoney, formatSignedMoney } = useMoneyFormat()
  const { formatShare, formatSignedShare } = usePercentFormat()
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.performance.${key}`, values)
  const money = (value: number) => `${formatMoney(value)} ${currency}`
  const signedMoney = (value: number | null) =>
    value === null ? '—' : `${formatSignedMoney(value)} ${currency}`
  const share = (rate: number | null) =>
    rate === null ? '—' : formatShare(rate)

  return (
    <section
      className="wallet-panel performance-stats"
      aria-label={text('summary')}
    >
      <dl>
        <Stat
          label={text('profit')}
          value={signedMoney(summary.profit)}
          tone={getTone(summary.profit)}
        >
          {text('profitNote', { open: formatSignedMoney(summary.openResult) })}
        </Stat>
        <Stat
          label={text('return')}
          value={
            summary.returnRate === null
              ? '—'
              : formatSignedShare(summary.returnRate)
          }
          tone={getTone(summary.returnRate ?? 0)}
        >
          {text('returnNote', { amount: formatMoney(summary.paidIn) })}
        </Stat>
        <Stat label={text('value')} value={money(summary.value)}>
          {text('valueNote')}
        </Stat>
        <Stat label={text('drawdown')} value={share(maxDrawdown)}>
          {text('drawdownNote')}
        </Stat>
        <Stat label={text('winRate')} value={share(summary.winRate)}>
          {text('winRateNote', {
            wins: summary.wins.toLocaleString(locale),
            count: summary.closedCount.toLocaleString(locale)
          })}
        </Stat>
        <Stat
          label={text('profitFactor')}
          value={
            summary.profitFactor === null
              ? '—'
              : formatMoney(summary.profitFactor)
          }
        >
          {text('profitFactorNote')}
        </Stat>
        <Stat
          label={text('averageWin')}
          value={signedMoney(summary.averageWin)}
          tone={getTone(summary.averageWin ?? 0)}
        >
          {summary.best !== null &&
            text('best', { amount: formatSignedMoney(summary.best) })}
        </Stat>
        <Stat
          label={text('averageLoss')}
          value={signedMoney(summary.averageLoss)}
          tone={getTone(summary.averageLoss ?? 0)}
        >
          {summary.worst !== null &&
            text('worst', { amount: formatSignedMoney(summary.worst) })}
        </Stat>
      </dl>
    </section>
  )
}
