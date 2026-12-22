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

// Candles with volume below them, in the app's colors.
export function createCandleChart(container: HTMLElement): CandleChart {
  const border = readToken('--dash-border')
  const upColor = readToken('--dash-green')
  const downColor = readToken('--dash-red')
  const chart = createChart(container, {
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
