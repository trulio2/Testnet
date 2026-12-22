import { useCallback } from 'react'
import IoC from '@/modules/ioc'
import {
  type BollingerSettings,
  type Candle,
  type IchimokuSettings,
  type IIndicatorsService,
  type Indicator,
  type IndicatorComputations,
  type IndicatorSettings,
  type IndicatorType,
  type MacdSettings,
  type MovingAverageSettings,
  type PivotSettings,
  type RsiSettings,
  SERVICES,
  type SymbolId,
  type Timeframe
} from '@/types'
import {
  createDefaultSettings,
  INDICATOR_LIMITS,
  MOVING_AVERAGE_METHODS,
  PIVOT_LABEL_POSITIONS,
  PIVOT_LEVEL_NAMES,
  PIVOT_TIMEFRAMES,
  PIVOT_TYPES,
  PRICE_SOURCES
} from '@/utils'
import useLocale from '../locale/useLocale'

const indicatorsService = IoC.getOrCreateInstance<IIndicatorsService>(
  SERVICES.INDICATORS
)

const indicatorActions = {
  addIndicator: (type: IndicatorType) => indicatorsService.addIndicator(type),
  updateIndicator: (id: number, settings: IndicatorSettings) =>
    indicatorsService.updateIndicator(id, settings),
  setIndicatorVisible: (id: number, visible: boolean) =>
    indicatorsService.setIndicatorVisible(id, visible),
  setAllIndicatorsVisible: (visible: boolean) =>
    indicatorsService.setAllIndicatorsVisible(visible),
  setLegendCollapsed: (collapsed: boolean) =>
    indicatorsService.setLegendCollapsed(collapsed),
  removeIndicator: (id: number) => indicatorsService.removeIndicator(id)
}

const indicatorOptions = {
  methods: MOVING_AVERAGE_METHODS,
  sources: PRICE_SOURCES,
  pivotTypes: PIVOT_TYPES,
  pivotTimeframes: PIVOT_TIMEFRAMES,
  labelPositions: PIVOT_LABEL_POSITIONS,
  levelNames: PIVOT_LEVEL_NAMES,
  limits: INDICATOR_LIMITS,
  createDefaultSettings
}

const indicatorComputations: IndicatorComputations = {
  computeMovingAverage: (
    settings: MovingAverageSettings,
    candles: Candle[],
    timeframe: Timeframe
  ) => indicatorsService.computeMovingAverage(settings, candles, timeframe),
  computeIchimoku: (
    settings: IchimokuSettings,
    candles: Candle[],
    timeframe: Timeframe
  ) => indicatorsService.computeIchimoku(settings, candles, timeframe),
  computeBollinger: (
    settings: BollingerSettings,
    candles: Candle[],
    timeframe: Timeframe
  ) => indicatorsService.computeBollinger(settings, candles, timeframe),
  computeRsi: (settings: RsiSettings, candles: Candle[]) =>
    indicatorsService.computeRsi(settings, candles),
  computeMacd: (settings: MacdSettings, candles: Candle[]) =>
    indicatorsService.computeMacd(settings, candles),
  loadPivotLevels: (
    symbol: SymbolId,
    settings: PivotSettings,
    timeframe: Timeframe
  ) => indicatorsService.loadPivotLevels(symbol, settings, timeframe),
  getTimeframeSeconds: (timeframe: Timeframe) =>
    indicatorsService.getTimeframeSeconds(timeframe)
}

export function useIndicators() {
  return indicatorsService.getIndicators()
}

// An indicator with its settings, such as "SMA 9 close".
export function useIndicatorLabel() {
  const { t } = useLocale()

  return useCallback(
    (indicator: Indicator) => {
      const name = t(`components.indicators.shortNames.${indicator.type}`)

      switch (indicator.type) {
        case 'movingAverage': {
          const { length, method, offset, source } = indicator.settings
          const parts = [
            method.toUpperCase(),
            length,
            t(`components.indicators.sources.${source}`)
          ]

          return (offset ? [...parts, offset] : parts).join(' ')
        }
        case 'bollinger': {
          const { length, multiplier, offset, source } = indicator.settings
          const parts = [
            name,
            length,
            t(`components.indicators.sources.${source}`),
            multiplier
          ]

          return (offset ? [...parts, offset] : parts).join(' ')
        }
        case 'ichimoku': {
          const {
            basePeriods,
            conversionPeriods,
            displacement,
            laggingPeriods
          } = indicator.settings

          return [
            name,
            conversionPeriods,
            basePeriods,
            laggingPeriods,
            displacement
          ].join(' ')
        }
        case 'rsi': {
          const { length, source } = indicator.settings

          return [
            name,
            length,
            t(`components.indicators.sources.${source}`)
          ].join(' ')
        }
        case 'macd': {
          const { fastLength, signalLength, slowLength, source } =
            indicator.settings

          return [
            name,
            fastLength,
            slowLength,
            signalLength,
            t(`components.indicators.sources.${source}`)
          ].join(' ')
        }
        default: {
          const { pivotType, timeframe } = indicator.settings

          return [
            name,
            t(`components.indicators.pivotTypes.${pivotType}`),
            t(`components.indicators.pivotTimeframes.${timeframe}`)
          ].join(' ')
        }
      }
    },
    [t]
  )
}

export function useIndicatorLegendCollapsed() {
  return indicatorsService.isLegendCollapsed()
}

export function useIndicatorActions() {
  return indicatorActions
}

export function useIndicatorOptions() {
  return indicatorOptions
}

export function useIndicatorComputations() {
  return indicatorComputations
}
