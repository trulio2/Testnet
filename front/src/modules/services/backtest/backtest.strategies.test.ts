import { describe, expect, it } from 'vitest'
import type { Strategy } from '@/types'
import {
  addCondition,
  addRule,
  changeCondition,
  changePivotType,
  changeRule,
  createSavedStrategy,
  DEFAULT_TARGETS,
  getPivotLevelNames,
  removeCondition,
  removeRule,
  STRATEGY_TEMPLATES
} from './backtest.strategies'
import { getStrategyProblems } from './backtest.validation'

const create = (): Strategy => createSavedStrategy(1, 'weeklyPivots').strategy

const getIds = ({ rules }: Strategy) =>
  rules.flatMap((rule) => [rule.id, ...rule.conditions.map(({ id }) => id)])

describe('templates', () => {
  it.each(STRATEGY_TEMPLATES)('%s is ready to run', (template) => {
    const { strategy } = createSavedStrategy(1, template)

    expect(getStrategyProblems(strategy, '1d')).toEqual([])
    expect(new Set(getIds(strategy)).size).toBe(getIds(strategy).length)
  })
})

describe('editing', () => {
  it('gives every new part its own id', () => {
    let strategy = addRule(addRule(create(), 'buy'), 'sell')

    strategy = addCondition(strategy, 1)
    strategy = addCondition(removeRule(strategy, 4), 1)

    expect(new Set(getIds(strategy)).size).toBe(getIds(strategy).length)
    expect(getStrategyProblems(strategy, '1d')).toEqual([])
  })

  it('leaves the original alone', () => {
    const strategy = create()
    const before = structuredClone(strategy)

    changeCondition(strategy, 1, 2, { comparison: 'above' })
    removeCondition(strategy, 1, 2)
    addRule(strategy, 'buy')

    expect(strategy).toEqual(before)
  })

  it('keeps the optional conditions needed possible', () => {
    const getMin = ({ rules }: Strategy) => rules[0].minOptional
    const one = changeCondition(create(), 1, 2, { isRequired: false })
    const two = changeCondition(one, 1, 3, { isRequired: false })
    const both = changeRule(two, 1, (rule) => ({ ...rule, minOptional: 2 }))

    expect(getMin(one)).toBe(1)
    expect(getMin(two)).toBe(1)
    expect(getMin(both)).toBe(2)
    expect(getMin(removeCondition(both, 1, 2))).toBe(1)
    expect(
      getMin(
        changeCondition(
          changeCondition(both, 1, 2, { isRequired: true }),
          1,
          3,
          {
            isRequired: true
          }
        )
      )
    ).toBe(0)
  })
})

describe('pivot levels', () => {
  it('knows which levels each type has', () => {
    expect(getPivotLevelNames('dm')).toEqual(['P', 'S1', 'R1'])
    expect(getPivotLevelNames('fibonacci')).toContain('S3')
    expect(getPivotLevelNames('fibonacci')).not.toContain('S4')
  })

  it('stays on the same side when a type lacks the level', () => {
    const pivot = DEFAULT_TARGETS.pivot

    expect(changePivotType({ ...pivot, level: 'R3' }, 'dm')).toMatchObject({
      pivotType: 'dm',
      level: 'R1'
    })
    expect(changePivotType({ ...pivot, level: 'S3' }, 'dm')).toMatchObject({
      level: 'S1'
    })
    expect(changePivotType({ ...pivot, level: 'R3' }, 'classic')).toMatchObject(
      {
        level: 'R3'
      }
    )
  })
})
