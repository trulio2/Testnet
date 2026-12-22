import { useEffect, useRef, useState } from 'react'
import {
  type IChartApi,
  LineStyle,
  LineType,
  type SeriesMarker,
  type UTCTimestamp
} from 'lightweight-charts'
import {
  useHistoryConfig,
  useLocale,
  useMoneyFormat,
  useSymbol,
  useTargetLabel
} from '@/modules/services'
import type {
  BacktestConfig,
  BacktestResult,
  BacktestTrade,
  Candle,
  CandleValues,
  TargetLine
} from '@/types'
import { getOscillatorDecimals } from '@/utils'
import {
  type CandleChart,
  createCandleChart,
  createLineChart,
  FULL_RANGE_TIME_SCALE,
  type LineChart,
  readToken,
  setChartData
} from '../priceChart/candleChart'
import { ChartLink } from '../priceChart/chartLink'
import { ChartPanes } from '../priceChart/ChartPanes'
import {
  groupOscillators,
  isOscillatorLine,
  SignalPane,
  toPaneData
} from '../priceChart/oscillators'

// The same on both charts, so that a date is at the same place in each.
const PRICE_SCALE_WIDTH = 92
const FOCUS_MARGIN_CANDLES = 40
const LINE_COLORS = 5

interface ChartsView {
  price: CandleChart
  value: LineChart
  link: ChartLink
  panes: ChartPanes
}

interface BacktestChartsProps {
  config: BacktestConfig
  result: BacktestResult
  // The trade to show. A new object shows the same one again.
  focus: { trade: BacktestTrade } | null
}

// Past the last color, lines share a neutral one. Their names still tell them apart.
const getLineToken = (order: number) =>
  order < LINE_COLORS ? `--chart-line-${order + 1}` : '--dash-muted'

const getLineColor = (order: number) => readToken(getLineToken(order))

function addTargetLines(
  chart: IChartApi,
  { subject, target, values }: TargetLine,
  candles: Candle[],
  color: string
) {
  const addLine = (lineValues: CandleValues, lineStyle: LineStyle) => {
    const line = chart.addLineSeries({
      color,
      lineStyle,
      lineWidth: 1,
      // Pivot levels hold for a whole period and then jump.
      lineType: target.type === 'pivot' ? LineType.WithSteps : LineType.Simple,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      // A level far from the price shouldn't squash the candles.
      autoscaleInfoProvider: () => null
    })

    line.setData(toPaneData(candles, lineValues))

    return line
  }

  // The line that was compared is solid, and what it was compared with dashed.
  return subject
    ? [addLine(subject, LineStyle.Solid), addLine(values, LineStyle.Dashed)]
    : [addLine(values, LineStyle.Solid)]
}

function getMarkers(
  trades: BacktestTrade[],
  { downColor, upColor }: CandleChart,
  getLabel: (trade: BacktestTrade) => string | undefined
): SeriesMarker<UTCTimestamp>[] {
  return trades.map((trade) => {
    const { side, time } = trade
    const text = getLabel(trade)

    return {
      text,
      size: text ? 2 : 1,
      time: time as UTCTimestamp,
      position: side === 'buy' ? 'belowBar' : 'aboveBar',
      shape: side === 'buy' ? 'arrowUp' : 'arrowDown',
      color: side === 'buy' ? upColor : downColor
    }
  })
}

export default function BacktestCharts({
  config: { request, strategy },
  result: { candles, equity, targetLines, trades },
  focus
}: BacktestChartsProps) {
  const { t } = useLocale()
  const { formatCandleTime } = useHistoryConfig()
  const { formatMoney } = useMoneyFormat()
  const {
    config: market,
    formatNumber,
    formatPrice
  } = useSymbol(request.symbol)
  const getTargetLabel = useTargetLabel()
  const [hovered, setHovered] = useState<number | null>(null)
  const [hiddenLines, setHiddenLines] = useState<number[]>([])
  const sectionRef = useRef<HTMLDivElement>(null)
  const priceRef = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)
  const valueRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<ChartsView | null>(null)
  const signalPanesRef = useRef<SignalPane[]>([])
  const text = (key: string) => t(`components.backtest.charts.${key}`)
  const startLabel = text('start')
  const buyLabel = t('components.backtest.sides.buy')
  const sellLabel = t('components.backtest.sides.sell')
  const { startingBalance } = strategy
  const priceLines = targetLines.filter((line) => !isOscillatorLine(line))
  const toggleLine = (line: number) =>
    setHiddenLines(
      hiddenLines.includes(line)
        ? hiddenLines.filter((item) => item !== line)
        : [...hiddenLines, line]
    )
  // The last candle while nothing is pointed at.
  const index =
    hovered !== null && equity[hovered] ? hovered : equity.length - 1
  const { buyAndHold, equity: value, time } = equity[index]

  useEffect(() => {
    if (!priceRef.current || !panesRef.current || !valueRef.current) return

    const price = createCandleChart(priceRef.current)
    const value = createLineChart(valueRef.current)
    const link = new ChartLink(setHovered)
    const panes = new ChartPanes(
      price,
      panesRef.current,
      link,
      PRICE_SCALE_WIDTH
    )
    const view: ChartsView = { price, value, link, panes }

    for (const { chart } of [view.price, view.value]) {
      chart.applyOptions({
        rightPriceScale: { minimumWidth: PRICE_SCALE_WIDTH },
        timeScale: FULL_RANGE_TIME_SCALE
      })
    }

    link.add(value.chart, value.strategy)
    viewRef.current = view

    return () => {
      viewRef.current = null
      signalPanesRef.current = []
      panes.dispose()
      view.price.chart.remove()
      view.value.chart.remove()
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    view.price.chart.applyOptions({
      localization: { priceFormatter: formatPrice }
    })
    view.price.candles.applyOptions({
      priceFormat: {
        type: 'price',
        precision: market.priceDecimals,
        minMove: market.tickSize
      }
    })
    view.value.chart.applyOptions({
      localization: { priceFormatter: formatMoney }
    })
  }, [market, formatPrice, formatMoney])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const toPoint = (pointTime: number, pointValue: number) => ({
      time: pointTime as UTCTimestamp,
      value: pointValue
    })

    setChartData(view.price, candles)
    view.value.strategy.setData(
      equity.map((point) => toPoint(point.time, point.equity))
    )
    view.value.buyAndHold.setData(
      equity.map((point) => toPoint(point.time, point.buyAndHold))
    )
    view.value.chart.timeScale().fitContent()
    view.price.chart.timeScale().fitContent()
  }, [candles, equity])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const lines = targetLines
      .filter((line) => !isOscillatorLine(line))
      .flatMap((line, order) =>
        hiddenLines.includes(order)
          ? []
          : addTargetLines(view.price.chart, line, candles, getLineColor(order))
      )

    return () => {
      if (viewRef.current !== view) return

      lines.forEach((line) => view.price.chart.removeSeries(line))
    }
  }, [candles, targetLines, hiddenLines])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const colors = {
      line: getLineColor(0),
      signal: getLineColor(1),
      level: readToken('--dash-muted')
    }
    const signalPanes = groupOscillators(targetLines).map((lines, order) => {
      const pane = view.panes.add(order)
      const decimals = getOscillatorDecimals(
        lines[0].target.type === 'macd' ? 'macd' : 'rsi',
        market.priceDecimals
      )

      pane.chart.applyOptions({ timeScale: FULL_RANGE_TIME_SCALE })

      return new SignalPane(pane, lines, candles, colors, decimals, (value) =>
        formatNumber(value, decimals)
      )
    })

    signalPanesRef.current = signalPanes
    view.panes.sync()

    return () => {
      if (viewRef.current !== view) return

      signalPanesRef.current = []
      signalPanes.forEach(({ pane }) => view.panes.remove(pane))
    }
  }, [candles, targetLines, market, formatNumber])

  // After the one above, which makes the panes.
  useEffect(() => {
    for (const { getValues, pane, target } of signalPanesRef.current) {
      pane.setLegend(getTargetLabel(target), getValues(index))
    }
  })

  useEffect(() => {
    const view = viewRef.current

    view?.price.candles.setMarkers(
      getMarkers(trades, view.price, (trade) =>
        trade === focus?.trade
          ? `${trade.side === 'buy' ? buyLabel : sellLabel} ${formatPrice(trade.price)}`
          : undefined
      )
    )
  }, [trades, focus, buyLabel, sellLabel, formatPrice])

  useEffect(() => {
    const view = viewRef.current

    if (!view) return

    const line = view.value.strategy.createPriceLine({
      price: startingBalance,
      color: readToken('--dash-muted'),
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: startLabel
    })

    return () => {
      // The effect that made the charts cleans up first on unmount.
      if (viewRef.current === view) view.value.strategy.removePriceLine(line)
    }
  }, [startingBalance, startLabel])

  useEffect(() => {
    const view = viewRef.current

    if (!view || !focus) return

    const target = candles.findIndex((item) => item.time === focus.trade.time)

    view.link.move({
      from: Math.max(target - FOCUS_MARGIN_CANDLES, 0),
      to: Math.min(target + FOCUS_MARGIN_CANDLES, candles.length - 1)
    })

    sectionRef.current?.scrollIntoView({ block: 'nearest' })
  }, [focus, candles])

  return (
    <div ref={sectionRef} className="backtest-charts">
      <div className="backtest-chart-title">
        <h3>{text('price')}</h3>
        <ul>
          <li>
            <span className="pnl-up" aria-hidden="true">
              ▲
            </span>
            {buyLabel}
          </li>
          <li>
            <span className="pnl-down" aria-hidden="true">
              ▼
            </span>
            {sellLabel}
          </li>
        </ul>
      </div>
      {priceLines.length > 0 && (
        <div className="backtest-lines" role="group" aria-label={text('lines')}>
          {priceLines.map(({ subject, target, values }, order) => {
            const current = [subject, values].flatMap((side) =>
              side ? [side[index]] : []
            )

            return (
              <button
                key={order}
                type="button"
                title={text('toggleLine')}
                aria-pressed={!hiddenLines.includes(order)}
                onClick={() => toggleLine(order)}
              >
                <span
                  className="backtest-key"
                  style={{ background: `var(${getLineToken(order)})` }}
                  aria-hidden="true"
                />
                {target.type === 'price'
                  ? text('fixedPrice')
                  : getTargetLabel(target)}{' '}
                <b>
                  {current
                    .map((item) =>
                      item === undefined ? '—' : formatPrice(item)
                    )
                    .join(' / ')}
                </b>
              </button>
            )
          })}
        </div>
      )}
      <div ref={priceRef} className="backtest-chart" />
      <div ref={panesRef} className="backtest-panes" />
      <div className="backtest-chart-title">
        <h3>{text('value')}</h3>
        <ul>
          <li>{formatCandleTime(time, request.timeframe)}</li>
          <li>
            <span className="backtest-key strategy" aria-hidden="true" />
            {text('strategy')} <b>{formatMoney(value)}</b>
          </li>
          <li>
            <span className="backtest-key hold" aria-hidden="true" />
            {text('hold')} <b>{formatMoney(buyAndHold)}</b>
          </li>
          <li>{market.quote}</li>
        </ul>
      </div>
      <div ref={valueRef} className="backtest-chart value" />
    </div>
  )
}
