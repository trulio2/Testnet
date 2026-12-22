import type {
  AverageTimeframe,
  BollingerBand,
  BuySize,
  ConditionTarget,
  IchimokuLine,
  MacdLine,
  PivotPeriod,
  RuleRepeat,
  SellSize,
  SharedStrategy,
  Strategy,
  StrategyCondition,
  StrategyRule,
  SymbolId,
  Timeframe,
  TradeSide
} from '@/types'
import {
  MOVING_AVERAGE_METHODS,
  PIVOT_LEVEL_NAMES,
  PIVOT_TIMEFRAMES,
  PIVOT_TYPES,
  SYMBOLS,
  TIMEFRAME_SECONDS
} from '@/utils'
import {
  BOLLINGER_BANDS,
  COMPARISONS,
  ICHIMOKU_LINES,
  MACD_LINES,
  STRATEGY_TEMPLATES
} from './backtest.strategies'
import { getStrategyProblems } from './backtest.validation'

export const MAX_NAME_LENGTH = 60
export const SHARE_PARAM = 'strategy'

const VERSION = 1
const MAX_TEXT_LENGTH = 20_000
const MAX_RULES = 100
const MAX_CONDITIONS = 100
const MAX_SLIPPAGE_RATE = 0.1

const TIMEFRAMES = Object.keys(TIMEFRAME_SECONDS) as Timeframe[]
const AVERAGE_TIMEFRAMES: AverageTimeframe[] = [...TIMEFRAMES, '1w']
const PIVOT_PERIODS = PIVOT_TIMEFRAMES.filter(
  (period): period is PivotPeriod => period !== 'auto'
)
const SIDES: TradeSide[] = ['buy', 'sell']
const BUY_SIZES: BuySize['type'][] = [
  'amount',
  'percentOfCapital',
  'percentOfCash'
]
const SELL_SIZES: SellSize['type'][] = ['quantity', 'percentOfHolding']
const REPEATS: RuleRepeat['type'][] = ['once', 'every']
const TARGET_TYPES: ConditionTarget['type'][] = [
  'price',
  'movingAverage',
  'pivot',
  'averageCost',
  'bollinger',
  'ichimoku',
  'ichimokuCross',
  'rsi',
  'macd'
]

type Fields = Record<string, unknown>

// Letters that are safe in an address, whatever language the name is in.
export function encodeStrategy(shared: SharedStrategy): string {
  const bytes = new TextEncoder().encode(
    JSON.stringify({ version: VERSION, ...shared })
  )
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')

  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function toFields(value: unknown): Fields {
  if (typeof value !== 'object' || value === null) throw new Error('No fields')

  return value as Fields
}

function toItems(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw new Error('No list')

  return value
}

function toNumber(value: unknown): number {
  if (typeof value !== 'number') throw new Error('No number')

  return value
}

function toOption<T>(value: unknown, options: T[]): T {
  if (!options.includes(value as T)) throw new Error('Unknown option')

  return value as T
}

function toTarget(value: unknown): ConditionTarget {
  const fields = toFields(value)
  const type = toOption(fields.type, TARGET_TYPES)
  const getTimeframe = () => toOption(fields.timeframe, AVERAGE_TIMEFRAMES)

  switch (type) {
    case 'price':
      return { type, price: toNumber(fields.price) }
    case 'averageCost':
      return { type, percent: toNumber(fields.percent) }
    case 'movingAverage':
      return {
        type,
        method: toOption(fields.method, MOVING_AVERAGE_METHODS),
        length: toNumber(fields.length),
        timeframe: getTimeframe()
      }
    case 'bollinger':
      return {
        type,
        length: toNumber(fields.length),
        multiplier: toNumber(fields.multiplier),
        band: toOption<BollingerBand>(fields.band, BOLLINGER_BANDS),
        timeframe: getTimeframe()
      }
    case 'ichimoku':
      return {
        type,
        conversionPeriods: toNumber(fields.conversionPeriods),
        basePeriods: toNumber(fields.basePeriods),
        laggingPeriods: toNumber(fields.laggingPeriods),
        displacement: toNumber(fields.displacement),
        line: toOption<IchimokuLine>(fields.line, ICHIMOKU_LINES),
        timeframe: getTimeframe()
      }
    case 'ichimokuCross':
      return {
        type,
        conversionPeriods: toNumber(fields.conversionPeriods),
        basePeriods: toNumber(fields.basePeriods),
        timeframe: getTimeframe()
      }
    case 'rsi':
      return {
        type,
        length: toNumber(fields.length),
        level: toNumber(fields.level),
        timeframe: getTimeframe()
      }
    case 'macd':
      return {
        type,
        fastLength: toNumber(fields.fastLength),
        slowLength: toNumber(fields.slowLength),
        signalLength: toNumber(fields.signalLength),
        line: toOption<MacdLine>(fields.line, MACD_LINES),
        timeframe: getTimeframe()
      }
    default:
      return {
        type,
        pivotType: toOption(fields.pivotType, PIVOT_TYPES),
        period: toOption(fields.period, PIVOT_PERIODS),
        level: toOption(fields.level, PIVOT_LEVEL_NAMES)
      }
  }
}

function toRepeat(value: unknown): RuleRepeat {
  const fields = toFields(value)
  const type = toOption(fields.type, REPEATS)

  return type === 'once'
    ? { type }
    : { type, candles: toNumber(fields.candles) }
}

// Only known fields are copied, and the ids are new, so nothing else gets in.
function toStrategy(value: unknown): Strategy {
  const fields = toFields(value)
  let nextId = 1

  const rules = toItems(fields.rules, MAX_RULES).map((item) => {
    const rule = toFields(item)
    const size = toFields(rule.size)
    const side = toOption(rule.side, SIDES)
    const id = nextId++
    const conditions = toItems(rule.conditions, MAX_CONDITIONS).map(
      (entry): StrategyCondition => {
        const condition = toFields(entry)

        return {
          id: nextId++,
          isRequired: condition.isRequired === true,
          comparison: toOption(condition.comparison, COMPARISONS),
          target: toTarget(condition.target)
        }
      }
    )

    return {
      id,
      side,
      conditions,
      minOptional: toNumber(rule.minOptional),
      repeat: toRepeat(rule.repeat),
      size: {
        type: toOption<string>(
          size.type,
          side === 'buy' ? BUY_SIZES : SELL_SIZES
        ),
        value: toNumber(size.value)
      }
    } as StrategyRule
  })

  return {
    rules,
    startingBalance: toNumber(fields.startingBalance),
    maxInvested:
      fields.maxInvested === null ? null : toNumber(fields.maxInvested)
  }
}

// Null when the text isn't a strategy. It comes from a link, so it can be anything.
export function decodeStrategy(text: string): SharedStrategy | null {
  if (text.length > MAX_TEXT_LENGTH) return null

  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, (letter) => letter.charCodeAt(0))
    const fields = toFields(JSON.parse(new TextDecoder().decode(bytes)))

    if (fields.version !== VERSION || typeof fields.name !== 'string') {
      return null
    }

    const slippageRate = toNumber(fields.slippageRate)
    const shared: SharedStrategy = {
      name: fields.name.slice(0, MAX_NAME_LENGTH),
      template: toOption(fields.template, STRATEGY_TEMPLATES),
      symbol: toOption(fields.symbol, Object.keys(SYMBOLS) as SymbolId[]),
      timeframe: toOption(fields.timeframe, TIMEFRAMES),
      slippageRate,
      strategy: toStrategy(fields.strategy)
    }
    const problems = getStrategyProblems(shared.strategy, shared.timeframe)
    const isValid =
      slippageRate >= 0 &&
      slippageRate <= MAX_SLIPPAGE_RATE &&
      problems.length === 0

    return isValid ? shared : null
  } catch {
    return null
  }
}
