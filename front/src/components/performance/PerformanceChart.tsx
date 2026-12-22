import { useEffect, useRef, useState } from 'react'
import { LineType, type UTCTimestamp } from 'lightweight-charts'
import { useLocale, useMoneyFormat, useWallet } from '@/modules/services'
import type { Currency, Performance, ValuePoint } from '@/types'
import {
  createLineChart,
  FULL_RANGE_TIME_SCALE,
  type LineChart
} from '../priceChart/candleChart'

const toPoint = (time: number, value: number) => ({
  time: time as UTCTimestamp,
  value
})

// Keeps what is on screen, unless that was everything.
function setPoints(
  { buyAndHold, chart, strategy }: LineChart,
  points: ValuePoint[]
) {
  const timeScale = chart.timeScale()
  const range = timeScale.getVisibleLogicalRange()
  const lastIndex = strategy.data().length - 1
  const isWhole = !range || (range.from <= 1 && range.to >= lastIndex - 1)

  strategy.setData(points.map(({ time, value }) => toPoint(time, value)))
  buyAndHold.setData(points.map(({ putIn, time }) => toPoint(time, putIn)))

  if (isWhole) timeScale.fitContent()
}

export default function PerformanceChart({
  currency,
  performance: { isFailed, points }
}: {
  currency: Currency
  performance: Performance
}) {
  const { t } = useLocale()
  const { formatMoney, formatSignedMoney } = useMoneyFormat()
  const { formatDateTime } = useWallet()
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<LineChart | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const text = (key: string) => t(`components.performance.${key}`)
  // The latest while nothing is pointed at.
  const shown = points?.[hovered ?? points.length - 1] ?? points?.at(-1)

  useEffect(() => {
    if (!containerRef.current) return

    const view = createLineChart(containerRef.current)

    view.chart.applyOptions({
      layout: { attributionLogo: true },
      timeScale: FULL_RANGE_TIME_SCALE
    })
    view.buyAndHold.applyOptions({ lineType: LineType.WithSteps })
    view.chart.subscribeCrosshairMove(({ logical, time }) =>
      setHovered(time === undefined ? null : (logical ?? null))
    )
    viewRef.current = view

    return () => {
      viewRef.current = null
      view.chart.remove()
    }
  }, [])

  useEffect(() => {
    viewRef.current?.chart.applyOptions({
      localization: { priceFormatter: formatMoney }
    })
  }, [formatMoney])

  useEffect(() => {
    if (viewRef.current && points) setPoints(viewRef.current, points)
  }, [points])

  return (
    <section className="wallet-panel" aria-label={text('chart')}>
      <header className="performance-header">
        <h2 className="wallet-panel-title">
          {text('chart')} ({currency})
        </h2>
        {shown && (
          <ul>
            <li>{formatDateTime(shown.time * 1000)}</li>
            <li>
              <span className="performance-key value" aria-hidden="true" />
              {text('value')} <b>{formatMoney(shown.value)}</b>
            </li>
            <li>
              <span className="performance-key put-in" aria-hidden="true" />
              {text('putIn')} <b>{formatMoney(shown.putIn)}</b>
            </li>
            <li>
              {text('profit')}{' '}
              <b>{formatSignedMoney(shown.value - shown.putIn)}</b>
            </li>
          </ul>
        )}
      </header>
      {isFailed && (
        <p className="performance-warning" role="status">
          {text('failed')}
        </p>
      )}
      <div className="performance-chart">
        <div ref={containerRef} />
        {!points && !isFailed && (
          <div className="spinner" role="status" aria-label={text('loading')} />
        )}
      </div>
    </section>
  )
}
