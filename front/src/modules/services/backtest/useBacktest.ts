import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import IoC from '@/modules/ioc'
import {
  type AverageTimeframe,
  type Comparison,
  type ConditionSubject,
  type ConditionTarget,
  type IBacktestService,
  type IHistoryService,
  type IMarketService,
  type ITradingService,
  type PriceTargetType,
  type SavedStrategy,
  SERVICES,
  type Strategy,
  type StrategyCondition,
  type StrategyRule,
  type StrategyTemplate,
  type SymbolId,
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
import { MAX_NAME_LENGTH, SHARE_PARAM } from './backtest.sharing'
import {
  addCondition,
  addRule,
  BOLLINGER_BANDS,
  changeCondition,
  changePivotType,
  changeRule,
  COMPARISONS,
  CONDITION_SUBJECTS,
  createTarget,
  DEFAULT_BUY_SIZES,
  DEFAULT_SELL_SIZES,
  getPivotLevelNames,
  getSubject,
  ICHIMOKU_LINES,
  MACD_LINES,
  PRICE_TARGET_TYPES,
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
  // The link comes back too, for when the browser doesn't allow copying.
  copyShareLink: async () => {
    const link = backtestService.getShareLink()

    try {
      await navigator.clipboard.writeText(link)

      return { link, isCopied: true }
    } catch {
      return { link, isCopied: false }
    }
  },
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

const pastRunActions = {
  open: (id: number, copyName: string) =>
    backtestService.openPastRun(id, copyName),
  remove: (id: number) => backtestService.removePastRun(id),
  clear: () => backtestService.clearPastRuns()
}

const strategyOptions = {
  maxNameLength: MAX_NAME_LENGTH,
  templates: STRATEGY_TEMPLATES,
  comparisons: COMPARISONS,
  subjects: CONDITION_SUBJECTS,
  priceTargetTypes: PRICE_TARGET_TYPES,
  getSubject,
  createTarget: (subject: ConditionSubject, comparison: Comparison) =>
    createTarget(
      subject === 'price' ? PRICE_TARGET_TYPES[0] : subject,
      comparison
    ),
  createPriceTarget: (type: PriceTargetType, comparison: Comparison) =>
    createTarget(type, comparison),
  bollingerBands: BOLLINGER_BANDS,
  ichimokuLines: ICHIMOKU_LINES,
  macdLines: MACD_LINES,
  limits: INDICATOR_LIMITS,
  buySizes: DEFAULT_BUY_SIZES,
  sellSizes: DEFAULT_SELL_SIZES,
  averageMethods: MOVING_AVERAGE_METHODS,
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

export function useStrategyLabel() {
  const { t } = useLocale()

  return ({ name, template }: Pick<SavedStrategy, 'name' | 'template'>) =>
    name.trim() || t(`components.backtest.templates.${template}`)
}

// Every saved strategy with the name to show for it, and the one being edited.
export function useStrategies() {
  const getLabel = useStrategyLabel()
  const strategies = backtestService.getStrategies()
  const active = backtestService.getActiveStrategy()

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
    startAll: () => backtestService.startAll(taker),
    cancel: () => backtestService.cancel()
  }
}

// What a condition needs prices for, such as "SMA 120 (1d)" or "RSI 14 (1d)".
export function useTargetLabel() {
  const { locale, t } = useLocale()

  return (target: ConditionTarget) => {
    const text = 'components.backtest.descriptions'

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
      case 'bollinger':
        return t(`${text}.bollinger`, {
          length: target.length,
          multiplier: target.multiplier.toLocaleString(locale),
          band: t(`components.backtest.bollingerBands.${target.band}`),
          timeframe: target.timeframe
        })
      case 'ichimoku':
        return t(`${text}.ichimoku`, {
          line: t(`components.backtest.ichimokuLines.${target.line}`),
          periods: [
            target.conversionPeriods,
            target.basePeriods,
            target.laggingPeriods,
            target.displacement
          ].join(' '),
          timeframe: target.timeframe
        })
      case 'ichimokuCross':
        return t(`${text}.ichimokuCross`, {
          conversion: target.conversionPeriods,
          base: target.basePeriods,
          timeframe: target.timeframe
        })
      case 'rsi':
        return t(`${text}.rsi`, {
          length: target.length,
          timeframe: target.timeframe
        })
      case 'macd':
        return t(`${text}.macd`, {
          periods: [
            target.fastLength,
            target.slowLength,
            target.signalLength
          ].join(' '),
          timeframe: target.timeframe
        })
      default:
        return t(`${text}.averageCost`, {
          percent: formatSignedPercent(target.percent, locale)
        })
    }
  }
}

// A condition in words, such as "Price is below SMA 120 (1d)".
export function useConditionLabel() {
  const { locale, t } = useLocale()
  const getTargetLabel = useTargetLabel()

  const getSides = (target: ConditionTarget): [string, string] => {
    const text = 'components.backtest'

    switch (target.type) {
      case 'rsi':
        return [getTargetLabel(target), target.level.toLocaleString(locale)]
      case 'macd':
        return [getTargetLabel(target), t(`${text}.macdLines.${target.line}`)]
      case 'ichimokuCross':
        return [
          t(`${text}.descriptions.conversionLine`, {
            periods: target.conversionPeriods,
            timeframe: target.timeframe
          }),
          t(`${text}.descriptions.baseLine`, { periods: target.basePeriods })
        ]
      default:
        return [t(`${text}.subjects.price`), getTargetLabel(target)]
    }
  }

  return ({ comparison, target }: StrategyCondition) => {
    const [subject, compared] = getSides(target)

    return `${subject} ${t(`components.backtest.comparisons.${comparison}`)} ${compared}`
  }
}

// A whole rule in words, such as "Buy 10% of starting money: Price is below 100.00".
export function useRuleLabel(symbol: SymbolId) {
  const { locale, t } = useLocale()
  const getConditionLabel = useConditionLabel()
  const { base, quote } = marketService.getSymbol(symbol)

  return ({ conditions, minOptional, side, size }: StrategyRule) => {
    const isPercent = size.type !== 'amount' && size.type !== 'quantity'
    const amount = `${size.value.toLocaleString(locale)}${isPercent ? '' : ' '}${t(`components.backtest.sizes.${size.type}`, { base, quote })}`
    const required = conditions
      .filter(({ isRequired }) => isRequired)
      .map(getConditionLabel)
    const optional = conditions
      .filter(({ isRequired }) => !isRequired)
      .map(getConditionLabel)

    if (optional.length > 0) {
      required.push(
        t('components.backtest.descriptions.optional', {
          count: minOptional,
          conditions: optional.join(', ')
        })
      )
    }

    return `${t(`components.backtest.sides.${side}`)} ${amount}: ${required.join(' + ')}`
  }
}

// Earlier runs to compare, and which of the saved strategies can run now.
export function usePastRuns() {
  const { locale } = useLocale()
  const getLabel = useStrategyLabel()
  const strategies = backtestService.getStrategies()
  const { timeframe } = historyService.getSelection()
  const isReady = ({ strategy }: SavedStrategy) =>
    backtestService.getProblems(strategy, timeframe).length === 0

  return {
    runs: backtestService.getPastRuns().map((run) => ({
      run,
      label: getLabel(run),
      feeLabel: formatFeePercent(run.config.feeRate, locale),
      slippageLabel: formatFeePercent(run.config.slippageRate, locale)
    })),
    readyCount: strategies.filter(isReady).length,
    leftOut: strategies.filter((saved) => !isReady(saved)).map(getLabel),
    ...pastRunActions
  }
}

// The strategy in the page's address, if someone followed a shared link.
export function useSharedStrategy() {
  const getLabel = useStrategyLabel()
  const [params, setParams] = useSearchParams()
  const text = params.get(SHARE_PARAM)
  const shared = useMemo(
    () => (text === null ? null : backtestService.readShared(text)),
    [text]
  )
  const dismiss = () => setParams({}, { replace: true })

  return {
    shared,
    isInvalid: text !== null && !shared,
    label: shared ? getLabel(shared) : '',
    dismiss,
    add: () => {
      if (shared) backtestService.addShared(shared)

      dismiss()
    }
  }
}
