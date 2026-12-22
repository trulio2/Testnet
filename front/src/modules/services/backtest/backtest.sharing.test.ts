import { describe, expect, it } from 'vitest'
import type { ConditionTarget, SharedStrategy } from '@/types'
import { decodeStrategy, encodeStrategy } from './backtest.sharing'
import {
  createSavedStrategy,
  DEFAULT_TARGETS,
  STRATEGY_TEMPLATES
} from './backtest.strategies'

const create = (
  template: SharedStrategy['template'] = 'weeklyPivots'
): SharedStrategy => {
  const { name, slippageRate, strategy } = createSavedStrategy(1, template)

  return {
    name,
    template,
    slippageRate,
    strategy,
    symbol: 'BTCUSD',
    timeframe: '1h'
  }
}

const encodeAny = (value: unknown) => encodeStrategy(value as SharedStrategy)

describe('sharing a strategy', () => {
  it.each(STRATEGY_TEMPLATES)('%s comes back the same', (template) => {
    expect(decodeStrategy(encodeStrategy(create(template)))).toEqual(
      create(template)
    )
  })

  const withTarget = (target: ConditionTarget): SharedStrategy => {
    const shared = create('blank')
    const [rule] = shared.strategy.rules

    return {
      ...shared,
      strategy: {
        ...shared.strategy,
        rules: [
          { ...rule, conditions: [{ ...rule.conditions[0], target }] }
        ] as SharedStrategy['strategy']['rules']
      }
    }
  }

  it.each(Object.values(DEFAULT_TARGETS))(
    'a rule with $type comes back the same',
    (target) => {
      const shared = withTarget(target)

      expect(decodeStrategy(encodeStrategy(shared))).toEqual(shared)
    }
  )

  it.each<ConditionTarget>([
    { ...DEFAULT_TARGETS.rsi, level: 101 },
    { ...DEFAULT_TARGETS.rsi, length: 1.5 },
    { ...DEFAULT_TARGETS.rsi, timeframe: '1m' },
    { ...DEFAULT_TARGETS.macd, fastLength: 26 },
    { ...DEFAULT_TARGETS.macd, line: 'histogram' as 'signal' },
    { ...DEFAULT_TARGETS.bollinger, multiplier: 0 },
    { ...DEFAULT_TARGETS.ichimoku, displacement: 0 },
    { ...DEFAULT_TARGETS.ichimokuCross, basePeriods: 501 }
  ])('refuses settings that make no sense: %o', (target) => {
    expect(decodeStrategy(encodeStrategy(withTarget(target)))).toBeNull()
  })

  it('keeps names in any language and is safe in an address', () => {
    const shared = { ...create(), name: 'Média móvel ÿ?> 買う 🚀' }
    const text = encodeStrategy(shared)

    expect(text).toMatch(/^[\w-]+$/)
    expect(decodeStrategy(text)?.name).toBe(shared.name)
  })

  it('copies only known fields', () => {
    const shared = create()
    const text = encodeAny({
      ...shared,
      extra: 1,
      strategy: { ...shared.strategy, extra: 1 }
    })

    expect(decodeStrategy(text)).toEqual(shared)
  })

  it('refuses anything else', () => {
    const shared = create()
    const text = encodeStrategy(shared)
    const { rules } = shared.strategy
    const withRule = (changes: object) =>
      encodeAny({
        ...shared,
        strategy: { ...shared.strategy, rules: [{ ...rules[0], ...changes }] }
      })

    for (const wrong of [
      '',
      'not a strategy',
      text.slice(0, -20),
      'A'.repeat(30_000),
      encodeAny({ ...shared, version: 2 }),
      encodeAny({ ...shared, symbol: 'toString' }),
      encodeAny({ ...shared, timeframe: '2h' }),
      encodeAny({ ...shared, slippageRate: 5 }),
      encodeAny({ ...shared, strategy: null }),
      withRule({ side: 'hold' }),
      withRule({ minOptional: 9 }),
      withRule({ size: { type: 'percentOfHolding', value: 10 } }),
      withRule({ size: { type: 'amount', value: -1 } }),
      withRule({ conditions: [{ comparison: 'near', target: {} }] })
    ]) {
      expect(decodeStrategy(wrong)).toBeNull()
    }
  })
})
