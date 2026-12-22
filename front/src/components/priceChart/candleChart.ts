import {
  ColorType,
  createChart,
  CrosshairMode,
  type HistogramData,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp
} from 'lightweight-charts'
import type { Candle } from '@/types'

const DEFAULT_BAR_SPACING = 8
const RIGHT_OFFSET_CANDLES = 6
const VOLUME_ALPHA = '66'

export interface CandleChart {
  chart: IChartApi
  candles: ISeriesApi<'Candlestick'>
  volume: ISeriesApi<'Histogram'>
  upColor: string
  downColor: string
}

export interface LineChart {
  chart: IChartApi
  strategy: ISeriesApi<'Line'>
  buyAndHold: ISeriesApi<'Line'>
}

// For prices that are all there from the start. The default spacing would only fit
// the last thousand or so.
export const FULL_RANGE_TIME_SCALE = {
  minBarSpacing: 0.001,
  rightOffset: 0,
  secondsVisible: false,
  fixLeftEdge: true,
  fixRightEdge: true
}

export function readToken(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
}

export function toCandleData(candle: Candle) {
  return { ...candle, time: candle.time as UTCTimestamp }
}

export function toVolumeData(
  candle: Candle,
  { upColor, downColor }: CandleChart
): HistogramData {
  const color = candle.close >= candle.open ? upColor : downColor

  return {
    time: candle.time as UTCTimestamp,
    value: candle.volume,
    color: `${color}${VOLUME_ALPHA}`
  }
}

export function setChartData(view: CandleChart, data: Candle[]) {
  view.candles.setData(data.map(toCandleData))
  view.volume.setData(data.map((candle) => toVolumeData(candle, view)))
}

function createBaseChart(container: HTMLElement): IChartApi {
  const border = readToken('--dash-border')

  return createChart(container, {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: readToken('--dash-panel') },
      textColor: readToken('--dash-muted'),
      fontFamily: readToken('--mono'),
      fontSize: 11,
      attributionLogo: true
    },
    grid: {
      vertLines: { color: border },
      horzLines: { color: border }
    },
    crosshair: { mode: CrosshairMode.Normal },
    handleScroll: { vertTouchDrag: false },
    rightPriceScale: { borderColor: border },
    timeScale: {
      borderColor: border,
      timeVisible: true,
      barSpacing: DEFAULT_BAR_SPACING,
      rightOffset: RIGHT_OFFSET_CANDLES
    }
  })
}

// A smaller one below the candles. Which of them shows the time is up to its owner.
export function createPaneChart(container: HTMLElement): IChartApi {
  const chart = createBaseChart(container)

  // The chart above it already shows the logo.
  chart.applyOptions({
    layout: { attributionLogo: false },
    timeScale: { visible: false }
  })

  return chart
}

// Candles with volume below them, in the app's colors.
export function createCandleChart(container: HTMLElement): CandleChart {
  const upColor = readToken('--dash-green')
  const downColor = readToken('--dash-red')
  const chart = createBaseChart(container)
  const candles = chart.addCandlestickSeries({
    upColor,
    downColor,
    wickUpColor: upColor,
    wickDownColor: downColor,
    borderVisible: false
  })
  const volume = chart.addHistogramSeries({
    priceScaleId: '',
    priceFormat: { type: 'volume' },
    lastValueVisible: false,
    priceLineVisible: false
  })

  candles.priceScale().applyOptions({
    scaleMargins: { top: 0.08, bottom: 0.22 }
  })
  volume.priceScale().applyOptions({
    scaleMargins: { top: 0.82, bottom: 0 }
  })

  return { chart, candles, volume, upColor, downColor }
}

// What the account would be worth, with the strategy and by only holding.
export function createLineChart(container: HTMLElement): LineChart {
  const chart = createBaseChart(container)
  const addLine = (token: string) =>
    chart.addLineSeries({
      color: readToken(token),
      lineWidth: 2,
      priceLineVisible: false
    })

  // The chart above it already shows the logo.
  chart.applyOptions({ layout: { attributionLogo: false } })

  // The strategy last, so it's drawn on top.
  const buyAndHold = addLine('--chart-hold')

  return { chart, buyAndHold, strategy: addLine('--chart-strategy') }
}
