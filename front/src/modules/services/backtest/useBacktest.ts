import { useMemo } from 'react'
import IoC from '@/modules/ioc'
import {
  type AverageTimeframe,
  type Comparison,
  type ConditionTarget,
  type IBacktestService,
  type IHistoryService,
  type IMarketService,
  type ITradingService,
  type SavedStrategy,
  SERVICES,
  type Strategy,
  type StrategyCondition,
  type StrategyRule,
  type StrategyTemplate,
  type TradeSide
} from '@/types'
import {
  formatDecimal,
  formatFeePercent,
  formatSignedPercent,
  INDICATOR_LIMITS,
  MOVING_AVERAGE_METHODS,
  PIVOT_TIMEFRAMES,
  PIVOT_TYPES,
  roundToDecimals,
  TIMEFRAME_SECONDS,
  toIsoDate
} from '@/utils'
import useLocale from '../locale/useLocale'
import { getAverageSeconds } from './backtest.series'
import {
  addCondition,
  addRule,
  changeCondition,
  changePivotType,
  changeRule,
  DEFAULT_BUY_SIZES,
  DEFAULT_SELL_SIZES,
  DEFAULT_TARGETS,
  getPivotLevelNames,
  removeCondition,
  removeRule,
  STRATEGY_TEMPLATES
} from './backtest.strategies'

const backtestService = IoC.getOrCreateInstance<IBacktestService>(
  SERVICES.BACKTEST
)
const historyService = IoC.getOrCreateInstance<IHistoryService>(
  SERVICES.HISTORY
)
const marketService = IoC.getOrCreateInstance<IMarketService>(SERVICES.MARKET)
const tradingService = IoC.getOrCreateInstance<ITradingService>(
  SERVICES.TRADING
)

const COMPARISONS: Comparison[] = [
  'below',
  'above',
  'crossesBelow',
  'crossesAbove'
]
const TARGET_TYPES: ConditionTarget['type'][] = [
  'movingAverage',
  'pivot',
  'price',
  'averageCost'
]
const averageTimeframes: AverageTimeframe[] = [
  ...marketService.getTimeframes(),
  '1w'
]

const strategyActions = {
  selectStrategy: (id: number) => backtestService.selectStrategy(id),
  addStrategy: (template: StrategyTemplate) =>
    backtestService.addStrategy(template),
  duplicateStrategy: (name: string) => backtestService.duplicateStrategy(name),
  deleteStrategy: () => backtestService.deleteStrategy(),
  renameStrategy: (name: string) => backtestService.updateSaved({ name }),
  setSlippagePercent: (percent: number) =>
    backtestService.updateSaved({ slippageRate: percent / 100 }),
  updateMoney: (
    changes: Partial<Pick<Strategy, 'startingBalance' | 'maxInvested'>>
  ) =>
    backtestService.updateStrategy((current) => ({ ...current, ...changes })),
  addRule: (side: TradeSide) =>
    backtestService.updateStrategy((current) => addRule(current, side)),
  updateRule: (
    ruleId: number,
    changes: Partial<Pick<StrategyRule, 'minOptional' | 'repeat' | 'size'>>
  ) =>
    backtestService.updateStrategy((current) =>
      changeRule(
        current,
        ruleId,
        (rule) => ({ ...rule, ...changes }) as StrategyRule
      )
    ),
  removeRule: (ruleId: number) =>
    backtestService.updateStrategy((current) => removeRule(current, ruleId)),
  addCondition: (ruleId: number) =>
    backtestService.updateStrategy((current) => addCondition(current, ruleId)),
  updateCondition: (
    ruleId: number,
    conditionId: number,
    changes: Partial<Omit<StrategyCondition, 'id'>>
  ) =>
    backtestService.updateStrategy((current) =>
      changeCondition(current, ruleId, conditionId, changes)
    ),
  removeCondition: (ruleId: number, conditionId: number) =>
    backtestService.updateStrategy((current) =>
      removeCondition(current, ruleId, conditionId)
    )
}

const strategyOptions = {
  templates: STRATEGY_TEMPLATES,
  comparisons: COMPARISONS,
  targetTypes: TARGET_TYPES,
  defaultTargets: DEFAULT_TARGETS,
  buySizes: DEFAULT_BUY_SIZES,
  sellSizes: DEFAULT_SELL_SIZES,
  averageMethods: MOVING_AVERAGE_METHODS,
  averageLength: INDICATOR_LIMITS.length,
  averageTimeframes,
  pivotTypes: PIVOT_TYPES,
  pivotPeriods: PIVOT_TIMEFRAMES.filter((period) => period !== 'auto'),
  getPivotLevelNames,
  changePivotType
}

export function useStrategyActions() {
  return strategyActions
}

export function useStrategyOptions() {
  return strategyOptions
}

// Every saved strategy with the name to show for it, and the one being edited.
export function useStrategies() {
  const { t } = useLocale()
  const strategies = backtestService.getStrategies()
  const active = backtestService.getActiveStrategy()
  const getLabel = ({ name, template }: SavedStrategy) =>
    name.trim() || t(`components.backtest.templates.${template}`)

  return {
    active,
    activeLabel: getLabel(active),
    slippagePercent: roundToDecimals(active.slippageRate * 100, 4),
    strategies: strategies.map((saved) => ({
      id: saved.id,
      label: getLabel(saved)
    }))
  }
}

export function useStrategyProblems() {
  const { strategy } = backtestService.getActiveStrategy()
  const { timeframe } = historyService.getSelection()

  return useMemo(
    () => ({
      problems: backtestService.getProblems(strategy, timeframe),
      // An average of smaller candles would change while a tested one is open.
      isTooSmall: (option: AverageTimeframe) =>
        getAverageSeconds(option) < TIMEFRAME_SECONDS[timeframe]
    }),
    [strategy, timeframe]
  )
}

// Rules fill like market orders, so they pay the account's taker fee.
export function useBacktest() {
  const { locale } = useLocale()
  const { slippageRate, strategy } = backtestService.getActiveStrategy()
  const selection = historyService.getSelection()
  const { taker } = tradingService.getFeeRates(selection.symbol)
  const run = backtestService.getRun()
  const request = historyService.getRequest()

  return {
    run,
    feeLabel: formatFeePercent(taker, locale),
    // Whether something was changed since the results shown.
    isOutdated:
      run.status === 'ready' &&
      (run.config.strategy !== strategy ||
        run.config.slippageRate !== slippageRate ||
        run.config.feeRate !== taker ||
        !request ||
        run.config.request.symbol !== request.symbol ||
        run.config.request.source !== request.source ||
        run.config.request.timeframe !== request.timeframe ||
        run.config.request.from !== request.from ||
        // Today isn't over, so its end keeps moving.
        toIsoDate(run.config.request.to) !== toIsoDate(request.to)),
    start: () => backtestService.start(taker),
    cancel: () => backtestService.cancel()
  }
}

// A condition in words, such as "Price is below the 120 SMA (1d)".
export function useConditionLabel() {
  const { locale, t } = useLocale()

  return ({ comparison, target }: StrategyCondition) => {
    const text = 'components.backtest.descriptions'
    const getTarget = () => {
      switch (target.type) {
        case 'price':
          return formatDecimal(
            target.price,
            Math.max(2, String(target.price).split('.')[1]?.length ?? 0),
            locale
          )
        case 'movingAverage':
          return t(`${text}.movingAverage`, {
            method: target.method.toUpperCase(),
            length: target.length,
            timeframe: target.timeframe
          })
        case 'pivot':
          return t(`${text}.pivot`, {
            level: target.level,
            type: t(`components.indicators.pivotTypes.${target.pivotType}`),
            period: t(`components.indicators.pivotTimeframes.${target.period}`)
          })
        default:
          return t(`${text}.averageCost`, {
            percent: formatSignedPercent(target.percent, locale)
          })
      }
    }

    return `${t(`components.backtest.comparisons.${comparison}`)} ${getTarget()}`
  }
}
