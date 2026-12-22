import type {
  ConditionTarget,
  Strategy,
  StrategyProblem,
  StrategyProblemReason,
  StrategyRule,
  Timeframe
} from '@/types'
import { INDICATOR_LIMITS, TIMEFRAME_SECONDS } from '@/utils'
import { getAverageSeconds } from './backtest.series'
import { getPivotLevelNames } from './backtest.strategies'

const isPositive = (value: number) => Number.isFinite(value) && value > 0
const isCount = (value: number) => Number.isInteger(value) && value >= 1
const isUpTo = (value: number, max: number) => isCount(value) && value <= max
const isPercent = (value: number) => isPositive(value) && value <= 100

function hasValidSettings(target: ConditionTarget): boolean {
  const { ichimokuPeriods, length, multiplier, oscillatorLength } =
    INDICATOR_LIMITS

  switch (target.type) {
    case 'price':
      return isPositive(target.price)
    case 'averageCost':
      return Number.isFinite(target.percent) && target.percent > -100
    case 'movingAverage':
      return isUpTo(target.length, length.max)
    case 'bollinger':
      return (
        isUpTo(target.length, length.max) &&
        target.multiplier >= multiplier.min &&
        target.multiplier <= multiplier.max
      )
    case 'ichimoku':
      return [
        target.conversionPeriods,
        target.basePeriods,
        target.laggingPeriods,
        target.displacement
      ].every((periods) => isUpTo(periods, ichimokuPeriods.max))
    case 'ichimokuCross':
      return [target.conversionPeriods, target.basePeriods].every((periods) =>
        isUpTo(periods, ichimokuPeriods.max)
      )
    case 'rsi':
      return (
        isUpTo(target.length, oscillatorLength.max) &&
        target.level >= 0 &&
        target.level <= 100
      )
    case 'macd':
      return [target.fastLength, target.slowLength, target.signalLength].every(
        (periods) => isUpTo(periods, oscillatorLength.max)
      )
    default:
      return true
  }
}

function getTargetProblem(
  target: ConditionTarget,
  timeframe: Timeframe
): StrategyProblemReason | null {
  if (!hasValidSettings(target)) return 'invalidNumber'

  // The gap would never change, or be the wrong way around.
  if (target.type === 'macd' && target.fastLength >= target.slowLength) {
    return 'fastNotShorter'
  }

  // A day can't be compared with an average that changes during it.
  if (
    'timeframe' in target &&
    getAverageSeconds(target.timeframe) < TIMEFRAME_SECONDS[timeframe]
  ) {
    return 'timeframeTooSmall'
  }

  return target.type !== 'pivot' ||
    getPivotLevelNames(target.pivotType).includes(target.level)
    ? null
    : 'unknownLevel'
}

function hasValidNumbers({ minOptional, repeat, size }: StrategyRule): boolean {
  const isSizeValid =
    size.type === 'amount' || size.type === 'quantity'
      ? isPositive(size.value)
      : isPercent(size.value)

  return (
    isSizeValid &&
    Number.isInteger(minOptional) &&
    minOptional >= 0 &&
    (repeat.type === 'once' || isCount(repeat.candles))
  )
}

export function getStrategyProblems(
  { maxInvested, rules, startingBalance }: Strategy,
  timeframe: Timeframe
): StrategyProblem[] {
  const problems: StrategyProblem[] = []

  if (
    !isPositive(startingBalance) ||
    (maxInvested !== null && !isPositive(maxInvested))
  ) {
    problems.push({ reason: 'invalidNumber' })
  }

  if (!rules.some(({ side }) => side === 'buy')) {
    problems.push({ reason: 'noBuyRule' })
  }

  for (const rule of rules) {
    const ruleId = rule.id
    const optional = rule.conditions.filter(({ isRequired }) => !isRequired)

    if (rule.conditions.length === 0) {
      problems.push({ reason: 'noConditions', ruleId })
    }

    if (!hasValidNumbers(rule)) {
      problems.push({ reason: 'invalidNumber', ruleId })
    }

    if (rule.minOptional > optional.length) {
      problems.push({ reason: 'tooManyOptional', ruleId })
    }

    for (const { id, target } of rule.conditions) {
      const reason = getTargetProblem(target, timeframe)

      if (reason) problems.push({ reason, ruleId, conditionId: id })
    }
  }

  return problems
}
