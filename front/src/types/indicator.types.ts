import type { Candle, SymbolId, Timeframe } from './market.types'

export type IndicatorType =
  'movingAverage' | 'bollinger' | 'ichimoku' | 'pivots' | 'rsi' | 'macd'

// Not in prices, so these are drawn below the candles, each on its own scale.
export type OscillatorType = 'rsi' | 'macd'

export type MovingAverageMethod = 'sma' | 'ema' | 'wma'

export type PriceSource =
  'open' | 'high' | 'low' | 'close' | 'hl2' | 'hlc3' | 'ohlc4'

export type PivotType =
  'traditional' | 'fibonacci' | 'woodie' | 'classic' | 'dm' | 'camarilla'

export type PivotTimeframe = 'auto' | 'day' | 'week' | 'month' | 'year'

export type PivotPeriod = Exclude<PivotTimeframe, 'auto'>

export type PivotLabelsPosition = 'left' | 'right'

export type PivotLevelName =
  'P' | 'R1' | 'S1' | 'R2' | 'S2' | 'R3' | 'S3' | 'R4' | 'S4' | 'R5' | 'S5'

export interface MovingAverageSettings {
  method: MovingAverageMethod
  length: number
  source: PriceSource
  offset: number
  color: string
  lineWidth: number
}

export interface IchimokuSettings {
  conversionPeriods: number
  basePeriods: number
  laggingPeriods: number
  displacement: number
  conversionColor: string
  baseColor: string
  laggingColor: string
  leadingAColor: string
  leadingBColor: string
  cloudUpColor: string
  cloudDownColor: string
  lineWidth: number
}

export interface BollingerSettings {
  length: number
  // How many standard deviations the bands are from the average.
  multiplier: number
  source: PriceSource
  offset: number
  basisColor: string
  upperColor: string
  lowerColor: string
  fillColor: string
  lineWidth: number
}

export interface RsiSettings {
  length: number
  source: PriceSource
  upperLevel: number
  lowerLevel: number
  color: string
  levelsColor: string
  lineWidth: number
}

export interface MacdSettings {
  fastLength: number
  slowLength: number
  signalLength: number
  source: PriceSource
  macdColor: string
  signalColor: string
  histogramUpColor: string
  histogramDownColor: string
  lineWidth: number
}

export interface PivotLevelStyle {
  color: string
  visible: boolean
}

export interface PivotSettings {
  pivotType: PivotType
  timeframe: PivotTimeframe
  pivotsBack: number
  showLabels: boolean
  showPrices: boolean
  labelsPosition: PivotLabelsPosition
  lineWidth: number
  levels: Record<PivotLevelName, PivotLevelStyle>
}

export interface IndicatorSettingsByType {
  movingAverage: MovingAverageSettings
  bollinger: BollingerSettings
  ichimoku: IchimokuSettings
  pivots: PivotSettings
  rsi: RsiSettings
  macd: MacdSettings
}

export type Indicator = {
  [T in IndicatorType]: {
    id: number
    type: T
    visible: boolean
    settings: IndicatorSettingsByType[T]
  }
}[IndicatorType]

export type IndicatorSettings = Indicator['settings']

export interface LinePoint {
  time: number
  value: number
}

export interface IchimokuLines {
  conversion: LinePoint[]
  base: LinePoint[]
  lagging: LinePoint[]
  leadingA: LinePoint[]
  leadingB: LinePoint[]
}

export interface BollingerLines {
  upper: LinePoint[]
  basis: LinePoint[]
  lower: LinePoint[]
}

// One for each candle, undefined where there aren't enough before it.
export type CandleValues = (number | undefined)[]

export interface MacdValues {
  macd: CandleValues
  signal: CandleValues
  histogram: CandleValues
}

export type PivotLevels = Partial<Record<PivotLevelName, number>>

export interface PivotPeriodLevels {
  startTime: number
  endTime: number
  levels: PivotLevels
}

export interface IndicatorComputations {
  computeMovingAverage(
    settings: MovingAverageSettings,
    candles: Candle[],
    timeframe: Timeframe
  ): LinePoint[]
  computeIchimoku(
    settings: IchimokuSettings,
    candles: Candle[],
    timeframe: Timeframe
  ): IchimokuLines
  computeBollinger(
    settings: BollingerSettings,
    candles: Candle[],
    timeframe: Timeframe
  ): BollingerLines
  computeRsi(settings: RsiSettings, candles: Candle[]): CandleValues
  computeMacd(settings: MacdSettings, candles: Candle[]): MacdValues
  loadPivotLevels(
    symbol: SymbolId,
    settings: PivotSettings,
    timeframe: Timeframe
  ): Promise<PivotPeriodLevels[]>
  getTimeframeSeconds(timeframe: Timeframe): number
}

export interface IIndicatorsService extends IndicatorComputations {
  getIndicators(): Indicator[]
  isLegendCollapsed(): boolean
  setLegendCollapsed(collapsed: boolean): void
  setAllIndicatorsVisible(visible: boolean): void
  addIndicator(type: IndicatorType): Indicator
  updateIndicator(id: number, settings: IndicatorSettings): void
  setIndicatorVisible(id: number, visible: boolean): void
  removeIndicator(id: number): void
}

export interface IndicatorsState {
  indicators: Indicator[]
  nextId: number
  isLegendCollapsed: boolean
  setIndicators(indicators: Indicator[], nextId?: number): void
  setLegendCollapsed(collapsed: boolean): void
}
