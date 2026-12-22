import { useEffect, useRef, useState } from 'react'
import {
  type CandlestickData,
  type HistogramData,
  LineStyle,
  type LogicalRange
} from 'lightweight-charts'
import {
  useCandles,
  useIndicatorComputations,
  useIndicatorLabel,
  useIndicators,
  useLiquidationPrice,
  useLocale,
  useOrderTypeLabel,
  usePosition,
  useSelectedTimeframe,
  useSymbol,
  useSymbolOrders
} from '@/modules/services'
import type { Order, SymbolId } from '@/types'
import IndicatorLegend from '../indicators/IndicatorLegend'
import IndicatorMenu from '../indicators/IndicatorMenu'
import {
  type CandleChart,
  createCandleChart,
  readToken,
  setChartData,
  toCandleData,
  toVolumeData
} from './candleChart'
import { ChartLink } from './chartLink'
import { ChartPanes } from './ChartPanes'
import { IndicatorLayers } from './IndicatorLayers'

const LOAD_OLDER_MARGIN_CANDLES = 40

interface ChartView extends CandleChart {
  entryColor: string
  layers: IndicatorLayers
}

interface HoveredCandle {
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export default function PriceChart({ symbol }: { symbol: SymbolId }) {
  const { t } = useLocale()
  const { config, formatNumber, formatPrice, formatQty } = useSymbol(symbol)
  const { timeframe, setTimeframe } = useSelectedTimeframe()
  const [hovered, setHovered] = useState<HoveredCandle | null>(null)
  const { status, timeframes, subscribe, loadOlder, reload } = useCandles(
    symbol,
    timeframe
  )
  const orders = useSymbolOrders(symbol)
  const getTypeLabel = useOrderTypeLabel()
  const position = usePosition(symbol)
  const liquidationPrice = useLiquidationPrice(symbol)
  const indicators = useIndicators()
  const indicatorComputations = useIndicatorComputations()
  const getIndicatorLabel = useIndicatorLabel()
  const containerRef = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<ChartView | null>(null)

  useEffect(() => {
    if (!containerRef.current || !panesRef.current) return

    const base = createCandleChart(containerRef.current)
    const { candles, chart, volume } = base
    const link = new ChartLink((index) => {
      // Every candle has both. Past the last one there is neither.
      const candle =
        index === null
          ? null
          : (candles.dataByIndex(index) as CandlestickData | null)
      const bar =
        index === null
          ? null
          : (volume.dataByIndex(index) as HistogramData | null)

      layers.setHovered(candle && index)

      if (!candle || !bar) {
        setHovered(null)
        return
      }

      setHovered({
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: bar.value
      })
    })
    const panes = new ChartPanes(base, panesRef.current, link)
    const layers = new IndicatorLayers(
      chart,
      candles,
      panes,
      indicatorComputations,
      `11px ${readToken('--mono')}`
    )

    viewRef.current = { ...base, entryColor: readToken('--dash-cyan'), layers }

    return () => {
      viewRef.current = null
      layers.dispose()
      panes.dispose()
      chart.remove()
    }
  }, [indicatorComputations])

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
    viewRef.current?.layers.setContext({
      symbol,
      timeframe,
      priceDecimals: config.priceDecimals,
      formatPrice,
      formatNumber,
      getLabel: getIndicatorLabel
    })
  }, [symbol, timeframe, config, formatPrice, formatNumber, getIndicatorLabel])

  useEffect(() => {
    viewRef.current?.layers.setIndicators(indicators)
  }, [indicators])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const timeScale = view.chart.timeScale()

    setChartData(view, [])
    view.layers.setCandles([])

    const unsubscribe = subscribe({
      onReset(data) {
        setChartData(view, data)
        view.layers.setCandles(data)
        timeScale.resetTimeScale()
      },
      onHistory(data, prepended) {
        const range = timeScale.getVisibleLogicalRange()
        const isFollowingLatest = timeScale.scrollPosition() >= 0

        setChartData(view, data)
        view.layers.setCandles(data)

        if (prepended === 0) {
          if (isFollowingLatest) timeScale.scrollToRealTime()
        } else if (range) {
          timeScale.setVisibleLogicalRange({
            from: range.from + prepended,
            to: range.to + prepended
          })
        }
      },
      onUpdate(candle) {
        view.candles.update(toCandleData(candle))
        view.volume.update(toVolumeData(candle, view))
        view.layers.updateCandle(candle)
      }
    })
    const handleRangeChange = (range: LogicalRange | null) => {
      if (range && range.from < LOAD_OLDER_MARGIN_CANDLES) void loadOlder()
    }

    timeScale.subscribeVisibleLogicalRangeChange(handleRangeChange)

    return () => {
      timeScale.unsubscribeVisibleLogicalRangeChange(handleRangeChange)
      unsubscribe()
    }
  }, [subscribe, loadOlder])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const getTitle = (order: Order) => {
      const parts = [
        order.market === 'spot' && t('components.chart.spot'),
        (order.isStop || order.exitGroup !== undefined) && getTypeLabel(order),
        order.exitGroup === undefined && t(`components.chart.${order.side}`),
        formatQty(order.qty)
      ]

      return parts.filter(Boolean).join(' ')
    }

    const lines = orders.map((order) =>
      view.candles.createPriceLine({
        price: order.price,
        color: order.side === 'buy' ? view.upColor : view.downColor,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: getTitle(order)
      })
    )

    if (position) {
      lines.push(
        view.candles.createPriceLine({
          price: position.avgEntry,
          color: view.entryColor,
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: `${t('components.chart.entry')} ${formatQty(position.qty)}`
        })
      )
    }

    if (liquidationPrice !== undefined) {
      lines.push(
        view.candles.createPriceLine({
          price: liquidationPrice,
          color: view.downColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: t('components.chart.liquidation')
        })
      )
    }

    return () => {
      // The chart effect's cleanup runs first on unmount and clears viewRef.
      if (viewRef.current !== view) return

      lines.forEach((line) => view.candles.removePriceLine(line))
    }
  }, [orders, position, liquidationPrice, formatQty, getTypeLabel, t])

  return (
    <section className="trade-panel chart-panel" aria-label={config.label}>
      <header className="chart-toolbar">
        <div
          className="chart-timeframes"
          role="group"
          aria-label={t('components.chart.timeframe')}
        >
          {timeframes.map((option) => (
            <button
              key={option}
              type="button"
              className={`chart-timeframe${option === timeframe ? ' active' : ''}`}
              aria-pressed={option === timeframe}
              onClick={() => setTimeframe(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <IndicatorMenu />
        {hovered && (
          <dl className="chart-legend">
            <dt>O</dt>
            <dd>{formatPrice(hovered.open)}</dd>
            <dt>H</dt>
            <dd>{formatPrice(hovered.high)}</dd>
            <dt>L</dt>
            <dd>{formatPrice(hovered.low)}</dd>
            <dt>C</dt>
            <dd>{formatPrice(hovered.close)}</dd>
            <dt>V</dt>
            <dd>{formatQty(hovered.volume)}</dd>
          </dl>
        )}
        <span className="chart-feed">
          {t(`components.chart.feedNote.${config.feed}`, {
            feed: config.feedLabel
          })}
        </span>
      </header>
      <div className="chart-canvas">
        <div className="chart-container">
          <div className="chart-main">
            <div ref={containerRef} className="chart-candles" />
            <IndicatorLegend />
          </div>
          <div ref={panesRef} className="chart-panes" />
        </div>
        {status === 'loading' && (
          <div className="chart-overlay">
            <div
              className="spinner"
              role="status"
              aria-label={t('components.chart.loading')}
            ></div>
          </div>
        )}
        {status === 'error' && (
          <div className="chart-overlay" role="alert">
            <p>{t('error.connectionError')}</p>
            <button
              type="button"
              className="btn accent"
              onClick={() => void reload()}
            >
              {t('error.retry')}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
