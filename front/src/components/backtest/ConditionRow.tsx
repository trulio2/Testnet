import {
  useLocale,
  useStrategyActions,
  useStrategyOptions,
  useStrategyProblems
} from '@/modules/services'
import type { ConditionTarget, StrategyCondition } from '@/types'
import NumberField from './NumberField'
import OptionSelect from './OptionSelect'

function TargetFields({
  target,
  onChange
}: {
  target: ConditionTarget
  onChange: (target: ConditionTarget) => void
}) {
  const { t } = useLocale()
  const options = useStrategyOptions()
  const { isTooSmall } = useStrategyProblems()
  const label = (key: string) => t(`components.backtest.fields.${key}`)

  switch (target.type) {
    case 'price':
      return (
        <NumberField
          label={label('price')}
          value={target.price}
          min={Number.MIN_VALUE}
          onChange={(price) => onChange({ ...target, price })}
        />
      )
    case 'averageCost':
      return (
        <>
          <NumberField
            label={label('percent')}
            value={target.percent}
            min={-99.99}
            onChange={(percent) => onChange({ ...target, percent })}
          />
          <span>%</span>
        </>
      )
    case 'movingAverage':
      return (
        <>
          <OptionSelect
            label={label('method')}
            value={target.method}
            options={options.averageMethods}
            getLabel={(method) => t(`components.indicators.methods.${method}`)}
            onChange={(method) => onChange({ ...target, method })}
          />
          <NumberField
            label={label('length')}
            value={target.length}
            min={options.averageLength.min}
            max={options.averageLength.max}
            isInteger
            onChange={(length) => onChange({ ...target, length })}
          />
          <OptionSelect
            label={label('averageTimeframe')}
            value={target.timeframe}
            options={options.averageTimeframes}
            getLabel={(timeframe) => timeframe}
            isDisabled={isTooSmall}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    default:
      return (
        <>
          <OptionSelect
            label={label('pivotPeriod')}
            value={target.period}
            options={options.pivotPeriods}
            getLabel={(period) =>
              t(`components.indicators.pivotTimeframes.${period}`)
            }
            onChange={(period) => onChange({ ...target, period })}
          />
          <OptionSelect
            label={label('pivotType')}
            value={target.pivotType}
            options={options.pivotTypes}
            getLabel={(type) => t(`components.indicators.pivotTypes.${type}`)}
            onChange={(type) => onChange(options.changePivotType(target, type))}
          />
          <OptionSelect
            label={label('level')}
            value={target.level}
            options={options.getPivotLevelNames(target.pivotType)}
            getLabel={(level) => level}
            onChange={(level) => onChange({ ...target, level })}
          />
        </>
      )
  }
}

export default function ConditionRow({
  ruleId,
  condition
}: {
  ruleId: number
  condition: StrategyCondition
}) {
  const { t } = useLocale()
  const { removeCondition, updateCondition } = useStrategyActions()
  const { comparisons, defaultTargets, targetTypes } = useStrategyOptions()
  const { problems } = useStrategyProblems()
  const { comparison, id, isRequired, target } = condition
  const label = (key: string) => t(`components.backtest.fields.${key}`)
  const update = (changes: Partial<Omit<StrategyCondition, 'id'>>) =>
    updateCondition(ruleId, id, changes)

  return (
    <li className="strategy-condition">
      <div className="strategy-condition-row">
        <div className="strategy-line">
          <OptionSelect
            label={label('need')}
            value={isRequired ? 'required' : 'optional'}
            options={['required', 'optional']}
            getLabel={(need) => t(`components.backtest.needs.${need}`)}
            onChange={(need) => update({ isRequired: need === 'required' })}
          />
          <OptionSelect
            label={label('comparison')}
            value={comparison}
            options={comparisons}
            getLabel={(option) =>
              t(`components.backtest.comparisons.${option}`)
            }
            onChange={(option) => update({ comparison: option })}
          />
          <OptionSelect
            label={label('target')}
            value={target.type}
            options={targetTypes}
            getLabel={(type) => t(`components.backtest.targets.${type}`)}
            onChange={(type) => update({ target: defaultTargets[type] })}
          />
          <TargetFields
            key={target.type}
            target={target}
            onChange={(next) => update({ target: next })}
          />
        </div>
        <button
          type="button"
          className="strategy-remove"
          aria-label={t('components.backtest.removeCondition')}
          title={t('components.backtest.removeCondition')}
          onClick={() => removeCondition(ruleId, id)}
        >
          ×
        </button>
      </div>
      {problems
        .filter(({ conditionId }) => conditionId === id)
        .map(({ reason }) => (
          <p key={reason} className="strategy-problem">
            {t(`components.backtest.problems.${reason}`)}
          </p>
        ))}
    </li>
  )
}
