import {
  type AutoscaleInfo,
  type HistogramData,
  type IPriceLine,
  type ISeriesApi,
  LineStyle,
  type LineWidth,
  type UTCTimestamp,
  type WhitespaceData
} from 'lightweight-charts'
import type {
  Candle,
  CandleValues,
  MacdSettings,
  MarketTarget,
  RsiSettings,
  TargetLine
} from '@/types'
import type { ChartPane, PaneValue } from './ChartPanes'
import { CloudPrimitive } from './chartPrimitives'

const FADED_ALPHA = '80'

type Line = ISeriesApi<'Line'>
type Format = (value: number) => string

// Every candle has a point, also without a value, so charts line up with the candles.
export function toPaneData(
  candles: Candle[],
  values: CandleValues
): { time: UTCTimestamp; value?: number }[] {
  return candles.map(({ time }, index) => {
    const value = values[index]

    return {
      time: time as UTCTimestamp,
      ...(value === undefined ? {} : { value })
    }
  })
}

// Levels stay in view, however far the line is from them.
export function includeLevels(
  info: AutoscaleInfo | null,
  levels: number[]
): AutoscaleInfo | null {
  if (!info) return null

  const { maxValue, minValue } = info.priceRange

  return {
    ...info,
    priceRange: {
      minValue: Math.min(minValue, ...levels),
      maxValue: Math.max(maxValue, ...levels)
    }
  }
}

export function addPaneLine(
  { chart }: ChartPane,
  getLevels: () => number[] = () => []
): Line {
  return chart.addLineSeries({
    priceLineVisible: false,
    crosshairMarkerVisible: false,
    autoscaleInfoProvider: (original: () => AutoscaleInfo | null) =>
      includeLevels(original(), getLevels())
  })
}

export const toPriceFormat = (formatter: Format, decimals: number) =>
  ({ type: 'custom', formatter, minMove: 10 ** -decimals }) as const

export function addPaneLevel(
  line: Line,
  price: number,
  color: string
): IPriceLine {
  return line.createPriceLine({
    price,
    color,
    lineWidth: 1,
    lineStyle: LineStyle.Dashed,
    axisLabelVisible: false,
    title: ''
  })
}

const toText = (value: number | undefined, format: Format) =>
  value === undefined ? '—' : format(value)

export class RsiPane {
  private line: Line
  private upper: IPriceLine
  private lower: IPriceLine
  private band = new CloudPrimitive()
  private levels: number[] = []
  private values: CandleValues = []
  private color = ''
  private format: Format = String

  constructor(public pane: ChartPane) {
    this.line = addPaneLine(pane, () => this.levels)
    this.upper = addPaneLevel(this.line, 0, '')
    this.lower = addPaneLevel(this.line, 0, '')
    this.line.attachPrimitive(this.band)
    pane.link(this.line)
  }

  public setFormat(format: Format, decimals: number) {
    this.format = format
    this.line.applyOptions({ priceFormat: toPriceFormat(format, decimals) })
  }

  public setData(
    candles: Candle[],
    values: CandleValues,
    settings: RsiSettings
  ) {
    const { color, levelsColor, lineWidth, lowerLevel, upperLevel } = settings
    const ends = [candles.at(0), candles.at(-1)].filter((item) => !!item)

    this.values = values
    this.color = color
    this.levels = [lowerLevel, upperLevel]
    this.line.applyOptions({ color, lineWidth: lineWidth as LineWidth })
    this.upper.applyOptions({ price: upperLevel, color: levelsColor })
    this.lower.applyOptions({ price: lowerLevel, color: levelsColor })
    this.line.setData(toPaneData(candles, values))
    this.band.setData(
      ends.map(({ time }) => ({ time, a: upperLevel, b: lowerLevel })),
      color,
      color
    )
  }

  public getValues(index: number): PaneValue[] {
    return [
      { color: this.color, text: toText(this.values[index], this.format) }
    ]
  }
}

// Bars away from zero are solid while they grow and faded while they shrink.
export function toHistogramData(
  candles: Candle[],
  values: CandleValues,
  {
    histogramDownColor,
    histogramUpColor
  }: Pick<MacdSettings, 'histogramDownColor' | 'histogramUpColor'>
): (HistogramData | WhitespaceData)[] {
  return toPaneData(candles, values).map((point, index) => {
    if (point.value === undefined) return point

    const previous = values[index - 1] ?? 0
    const isUp = point.value >= 0
    const isGrowing = isUp ? point.value >= previous : point.value <= previous
    const color = isUp ? histogramUpColor : histogramDownColor

    return {
      ...point,
      value: point.value,
      color: isGrowing ? color : `${color}${FADED_ALPHA}`
    }
  })
}

export class MacdPane {
  private histogram: ISeriesApi<'Histogram'>
  private macd: Line
  private signal: Line
  private values: [CandleValues, string][] = []
  private format: Format = String

  constructor(public pane: ChartPane) {
    this.histogram = pane.chart.addHistogramSeries({ priceLineVisible: false })
    this.macd = addPaneLine(pane)
    this.signal = addPaneLine(pane)
    pane.link(this.macd)
  }

  public setFormat(format: Format, decimals: number) {
    const priceFormat = toPriceFormat(format, decimals)

    this.format = format
    this.histogram.applyOptions({ priceFormat })
    this.macd.applyOptions({ priceFormat })
    this.signal.applyOptions({ priceFormat })
  }

  public setData(
    candles: Candle[],
    {
      histogram,
      macd,
      signal
    }: Record<'histogram' | 'macd' | 'signal', CandleValues>,
    settings: MacdSettings
  ) {
    const { histogramUpColor, macdColor, signalColor } = settings
    const lineWidth = settings.lineWidth as LineWidth

    this.values = [
      [macd, macdColor],
      [signal, signalColor],
      [histogram, histogramUpColor]
    ]
    this.macd.applyOptions({ color: macdColor, lineWidth })
    this.signal.applyOptions({ color: signalColor, lineWidth })
    this.histogram.setData(toHistogramData(candles, histogram, settings))
    this.macd.setData(toPaneData(candles, macd))
    this.signal.setData(toPaneData(candles, signal))
  }

  public getValues(index: number): PaneValue[] {
    return this.values.map(([values, color]) => ({
      color,
      text: toText(values[index], this.format)
    }))
  }
}

// What a backtest compared with something that isn't a price.
export const isOscillatorLine = ({ target }: TargetLine) =>
  target.type === 'rsi' || target.type === 'macd'

// Rules can compare the same indicator with several levels, which go together.
export function groupOscillators(lines: TargetLine[]): TargetLine[][] {
  const groups = new Map<string, TargetLine[]>()

  for (const line of lines.filter(isOscillatorLine)) {
    const key = JSON.stringify({ ...line.target, level: null, line: null })

    groups.set(key, [...(groups.get(key) ?? []), line])
  }

  return [...groups.values()]
}

// An indicator that rules used, with each level or line it was compared with.
export class SignalPane {
  public target: MarketTarget
  private values: [CandleValues, string][]

  constructor(
    public pane: ChartPane,
    lines: TargetLine[],
    candles: Candle[],
    colors: Record<'line' | 'signal' | 'level', string>,
    decimals: number,
    private format: Format
  ) {
    const [{ subject = [], target }] = lines
    const levels = lines.flatMap((line) =>
      line.target.type === 'rsi'
        ? [line.target.level]
        : line.target.type === 'macd' && line.target.line === 'zero'
          ? [0]
          : []
    )
    const signals = lines.filter(
      (line) => line.target.type === 'macd' && line.target.line === 'signal'
    )

    this.target = target
    this.values = [
      [subject, colors.line],
      ...signals.map(({ values }): [CandleValues, string] => [
        values,
        colors.signal
      ])
    ]

    const [main] = this.values.map(([values, color]) => {
      const line = addPaneLine(pane, () => levels)

      line.applyOptions({
        color,
        lineWidth: 1,
        lastValueVisible: false,
        priceFormat: toPriceFormat(format, decimals)
      })
      line.setData(toPaneData(candles, values))

      return line
    })

    levels.forEach((level) => addPaneLevel(main, level, colors.level))
    pane.link(main)
  }

  public getValues = (index: number): PaneValue[] =>
    this.values.map(([values, color]) => ({
      color,
      text: toText(values[index], this.format)
    }))
}
