import type {
  BollingerBand,
  BuySize,
  Comparison,
  ConditionSubject,
  ConditionTarget,
  IchimokuLine,
  MacdLine,
  PivotLevelName,
  PivotType,
  PriceTargetType,
  SavedStrategy,
  SellSize,
  Strategy,
  StrategyCondition,
  StrategyRule,
  StrategyTemplate,
  TradeSide
} from '@/types'
import { computePivotLevels, PIVOT_LEVEL_NAMES } from '@/utils'

export const STRATEGY_TEMPLATES: StrategyTemplate[] = [
  'weeklyPivots',
  'averageCross',
  'targetAndStop',
  'trendDips',
  'scaleIn',
  'breakout',
  'blank'
]

export const COMPARISONS: Comparison[] = [
  'below',
  'above',
  'crossesBelow',
  'crossesAbove'
]

export const CONDITION_SUBJECTS: ConditionSubject[] = [
  'price',
  'rsi',
  'macd',
  'ichimokuCross'
]

export const PRICE_TARGET_TYPES: PriceTargetType[] = [
  'movingAverage',
  'bollinger',
  'ichimoku',
  'pivot',
  'price',
  'averageCost'
]

export const BOLLINGER_BANDS: BollingerBand[] = ['lower', 'basis', 'upper']

export const ICHIMOKU_LINES: IchimokuLine[] = [
  'cloudTop',
  'cloudBottom',
  'conversion',
  'base',
  'leadingA',
  'leadingB',
  'lagging'
]

export const MACD_LINES: MacdLine[] = ['signal', 'zero']

export const DEFAULT_TARGETS: {
  [Type in ConditionTarget['type']]: Extract<ConditionTarget, { type: Type }>
} = {
  price: { type: 'price', price: 100 },
  movingAverage: {
    type: 'movingAverage',
    method: 'sma',
    length: 50,
    timeframe: '1d'
  },
  pivot: {
    type: 'pivot',
    pivotType: 'fibonacci',
    period: 'week',
    level: 'S1'
  },
  averageCost: { type: 'averageCost', percent: 10 },
  bollinger: {
    type: 'bollinger',
    length: 20,
    multiplier: 2,
    band: 'lower',
    timeframe: '1d'
  },
  ichimoku: {
    type: 'ichimoku',
    conversionPeriods: 9,
    basePeriods: 26,
    laggingPeriods: 52,
    displacement: 26,
    line: 'cloudTop',
    timeframe: '1d'
  },
  ichimokuCross: {
    type: 'ichimokuCross',
    conversionPeriods: 9,
    basePeriods: 26,
    timeframe: '1d'
  },
  rsi: { type: 'rsi', length: 14, level: 30, timeframe: '1d' },
  macd: {
    type: 'macd',
    fastLength: 12,
    slowLength: 26,
    signalLength: 9,
    line: 'signal',
    timeframe: '1d'
  }
}

export const getSubject = ({ type }: ConditionTarget): ConditionSubject =>
  type === 'rsi' || type === 'macd' || type === 'ichimokuCross' ? type : 'price'

const isUpward = (comparison: Comparison) =>
  comparison === 'above' || comparison === 'crossesAbove'

// What a condition starts with once its subject or target is chosen.
export function createTarget(
  type: ConditionTarget['type'],
  comparison: Comparison
): ConditionTarget {
  if (type === 'rsi' && isUpward(comparison)) {
    return { ...DEFAULT_TARGETS.rsi, level: 70 }
  }

  return type === 'bollinger' && isUpward(comparison)
    ? { ...DEFAULT_TARGETS.bollinger, band: 'upper' }
    : DEFAULT_TARGETS[type]
}

export const DEFAULT_BUY_SIZES: Record<BuySize['type'], BuySize> = {
  percentOfCapital: { type: 'percentOfCapital', value: 10 },
  percentOfCash: { type: 'percentOfCash', value: 25 },
  amount: { type: 'amount', value: 1000 }
}

export const DEFAULT_SELL_SIZES: Record<SellSize['type'], SellSize> = {
  percentOfHolding: { type: 'percentOfHolding', value: 100 },
  quantity: { type: 'quantity', value: 1 }
}

const SAMPLE_CANDLE = { time: 0, open: 2, high: 3, low: 1, close: 2, volume: 0 }

// Not every pivot type has all the levels.
export function getPivotLevelNames(type: PivotType): PivotLevelName[] {
  const levels = computePivotLevels(type, SAMPLE_CANDLE, SAMPLE_CANDLE.open)

  return PIVOT_LEVEL_NAMES.filter((name) => name in levels)
}

type Part = Pick<StrategyCondition, 'comparison' | 'target'> &
  Partial<Pick<StrategyCondition, 'isRequired'>>

function createRule(
  id: number,
  side: TradeSide,
  parts: Part[],
  size?: BuySize | SellSize
): StrategyRule {
  return {
    id,
    side,
    conditions: parts.map((part, index) => ({
      isRequired: true,
      ...part,
      id: id + index + 1
    })),
    minOptional: parts.some(({ isRequired }) => isRequired === false) ? 1 : 0,
    repeat: { type: 'once' },
    size:
      size ??
      (side === 'buy'
        ? DEFAULT_BUY_SIZES.percentOfCapital
        : DEFAULT_SELL_SIZES.percentOfHolding)
  } as StrategyRule
}

const { averageCost, movingAverage, pivot } = DEFAULT_TARGETS

const longAverage = { ...movingAverage, length: 200 }

const TEMPLATE_RULES: Record<StrategyTemplate, StrategyRule[]> = {
  weeklyPivots: [
    createRule(1, 'buy', [
      { comparison: 'below', target: { ...movingAverage, length: 120 } },
      { comparison: 'below', target: { ...pivot, level: 'S3' } }
    ]),
    createRule(
      4,
      'sell',
      [{ comparison: 'above', target: { ...pivot, level: 'R1' } }],
      { type: 'percentOfHolding', value: 25 }
    )
  ],
  averageCross: [
    createRule(
      1,
      'buy',
      [{ comparison: 'crossesAbove', target: movingAverage }],
      {
        type: 'percentOfCash',
        value: 100
      }
    ),
    createRule(3, 'sell', [
      { comparison: 'crossesBelow', target: movingAverage }
    ])
  ],
  targetAndStop: [
    createRule(
      1,
      'buy',
      [
        {
          comparison: 'crossesBelow',
          target: { ...movingAverage, method: 'ema', length: 20 }
        }
      ],
      { type: 'percentOfCash', value: 50 }
    ),
    createRule(3, 'sell', [
      { comparison: 'above', target: { ...averageCost, percent: 10 } }
    ]),
    createRule(5, 'sell', [
      { comparison: 'below', target: { ...averageCost, percent: -5 } }
    ])
  ],
  trendDips: [
    createRule(
      1,
      'buy',
      [
        { comparison: 'above', target: longAverage },
        {
          comparison: 'below',
          target: { ...movingAverage, method: 'ema', length: 20 },
          isRequired: false
        },
        {
          comparison: 'below',
          target: { ...pivot, level: 'S1' },
          isRequired: false
        }
      ],
      { type: 'percentOfCash', value: 50 }
    ),
    createRule(
      5,
      'sell',
      [{ comparison: 'above', target: { ...pivot, level: 'R2' } }],
      { type: 'percentOfHolding', value: 50 }
    ),
    createRule(7, 'sell', [{ comparison: 'below', target: longAverage }])
  ],
  scaleIn: [
    createRule(
      1,
      'buy',
      [{ comparison: 'below', target: { ...pivot, level: 'S1' } }],
      { type: 'percentOfCapital', value: 10 }
    ),
    createRule(
      3,
      'buy',
      [{ comparison: 'below', target: { ...pivot, level: 'S2' } }],
      { type: 'percentOfCapital', value: 20 }
    ),
    createRule(
      5,
      'buy',
      [{ comparison: 'below', target: { ...pivot, level: 'S3' } }],
      { type: 'percentOfCapital', value: 30 }
    ),
    createRule(
      7,
      'sell',
      [{ comparison: 'above', target: { ...pivot, level: 'R1' } }],
      { type: 'percentOfHolding', value: 50 }
    ),
    createRule(9, 'sell', [
      { comparison: 'above', target: { ...pivot, level: 'R2' } }
    ])
  ],
  breakout: [
    createRule(
      1,
      'buy',
      [
        {
          comparison: 'crossesAbove',
          target: { ...pivot, period: 'month', level: 'R1' }
        }
      ],
      { type: 'percentOfCash', value: 100 }
    ),
    createRule(3, 'sell', [
      {
        comparison: 'crossesBelow',
        target: { ...pivot, period: 'month', level: 'P' }
      }
    ])
  ],
  blank: [
    createRule(1, 'buy', [{ comparison: 'below', target: movingAverage }])
  ]
}

export function createSavedStrategy(
  id: number,
  template: StrategyTemplate
): SavedStrategy {
  return {
    id,
    name: '',
    template,
    slippageRate: 0.0005,
    strategy: {
      startingBalance: 10_000,
      maxInvested: null,
      rules: TEMPLATE_RULES[template]
    }
  }
}

export function getNextId(items: { id: number }[]): number {
  return Math.max(0, ...items.map(({ id }) => id)) + 1
}

// Rules and conditions share their ids, so problems and trades can point at either.
const getNextPartId = ({ rules }: Strategy) =>
  getNextId(rules.flatMap((rule) => [rule, ...rule.conditions]))

const countOptional = ({ conditions }: StrategyRule) =>
  conditions.filter(({ isRequired }) => !isRequired).length

// Keeps "at least N optional" possible. The first optional condition starts it at
// one, because with none needed it would change nothing.
function fitMinOptional(
  before: StrategyRule,
  after: StrategyRule
): StrategyRule {
  const count = countOptional(after)
  const wanted =
    countOptional(before) === 0 && count > 0
      ? Math.max(after.minOptional, 1)
      : after.minOptional

  return { ...after, minOptional: Math.min(wanted, count) }
}

export function changeRule(
  strategy: Strategy,
  ruleId: number,
  change: (rule: StrategyRule) => StrategyRule
): Strategy {
  return {
    ...strategy,
    rules: strategy.rules.map((rule) =>
      rule.id === ruleId ? fitMinOptional(rule, change(rule)) : rule
    )
  }
}

export function addRule(strategy: Strategy, side: TradeSide): Strategy {
  const part: Part =
    side === 'buy'
      ? { comparison: 'below', target: movingAverage }
      : { comparison: 'above', target: averageCost }

  return {
    ...strategy,
    rules: [
      ...strategy.rules,
      createRule(getNextPartId(strategy), side, [part])
    ]
  }
}

export function removeRule(strategy: Strategy, ruleId: number): Strategy {
  return {
    ...strategy,
    rules: strategy.rules.filter(({ id }) => id !== ruleId)
  }
}

export function addCondition(strategy: Strategy, ruleId: number): Strategy {
  const id = getNextPartId(strategy)

  return changeRule(strategy, ruleId, (rule) => ({
    ...rule,
    conditions: [
      ...rule.conditions,
      {
        id,
        isRequired: true,
        comparison: rule.side === 'buy' ? 'below' : 'above',
        target: movingAverage
      }
    ]
  }))
}

export function changeCondition(
  strategy: Strategy,
  ruleId: number,
  conditionId: number,
  changes: Partial<Omit<StrategyCondition, 'id'>>
): Strategy {
  return changeRule(strategy, ruleId, (rule) => ({
    ...rule,
    conditions: rule.conditions.map((condition) =>
      condition.id === conditionId ? { ...condition, ...changes } : condition
    )
  }))
}

export function removeCondition(
  strategy: Strategy,
  ruleId: number,
  conditionId: number
): Strategy {
  return changeRule(strategy, ruleId, (rule) => ({
    ...rule,
    conditions: rule.conditions.filter(({ id }) => id !== conditionId)
  }))
}

// Falls back to the first level on the same side when the new type lacks it.
export function changePivotType(
  target: Extract<ConditionTarget, { type: 'pivot' }>,
  pivotType: PivotType
): ConditionTarget {
  const hasLevel = getPivotLevelNames(pivotType).includes(target.level)
  const fallback = target.level.startsWith('R') ? 'R1' : 'S1'

  return { ...target, pivotType, level: hasLevel ? target.level : fallback }
}
