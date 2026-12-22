import { useEffect, useRef } from 'react'
import { useSymbol } from '@/modules/services'
import type { Candle, SymbolId } from '@/types'
import {
  type CandleChart,
  createCandleChart,
  FULL_RANGE_TIME_SCALE,
  setChartData
} from '../priceChart/candleChart'

interface HistoryChartProps {
  symbol: SymbolId
  candles: Candle[]
}

export default function HistoryChart({ symbol, candles }: HistoryChartProps) {
  const { config, formatPrice } = useSymbol(symbol)
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<CandleChart | null>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const view = createCandleChart(containerRef.current)

    view.chart.applyOptions({ timeScale: FULL_RANGE_TIME_SCALE })
    viewRef.current = view

    return () => {
      viewRef.current = null
      view.chart.remove()
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    view.chart.applyOptions({ localization: { priceFormatter: formatPrice } })
    view.candles.applyOptions({
      priceFormat: {
        type: 'price',
        precision: config.priceDecimals,
        minMove: config.tickSize
      }
    })
  }, [config, formatPrice])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    setChartData(view, candles)
    view.chart.timeScale().fitContent()
  }, [candles])

  return <div ref={containerRef} className="history-chart" />
}
