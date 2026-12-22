import {
  useLocale,
  useStrategyActions,
  useStrategyOptions,
  useStrategyProblems
} from '@/modules/services'
import type {
  AverageTimeframe,
  ConditionTarget,
  PriceTargetType,
  StrategyCondition
} from '@/types'
import NumberField from './NumberField'
import OptionSelect from './OptionSelect'

function TimeframeField({
  value,
  onChange
}: {
  value: AverageTimeframe
  onChange: (timeframe: AverageTimeframe) => void
}) {
  const { t } = useLocale()
  const { averageTimeframes } = useStrategyOptions()
  const { isTooSmall } = useStrategyProblems()

  return (
    <OptionSelect
      label={t('components.backtest.fields.averageTimeframe')}
      value={value}
      options={averageTimeframes}
      getLabel={(timeframe) => timeframe}
      isDisabled={isTooSmall}
      onChange={onChange}
    />
  )
}

function PeriodField({
  label,
  value,
  limits,
  onChange
}: {
  label: string
  value: number
  limits: { min: number; max: number }
  onChange: (value: number) => void
}) {
  return (
    <NumberField
      label={label}
      isLabelInline
      value={value}
      min={limits.min}
      max={limits.max}
      isInteger
      onChange={onChange}
    />
  )
}

// The settings of what's on the left of the comparison. The price has none.
function SubjectFields({
  target,
  onChange
}: {
  target: ConditionTarget
  onChange: (target: ConditionTarget) => void
}) {
  const { t } = useLocale()
  const { limits } = useStrategyOptions()
  const label = (key: string) => t(`components.backtest.fields.${key}`)

  switch (target.type) {
    case 'rsi':
      return (
        <>
          <NumberField
            label={label('rsiLength')}
            value={target.length}
            min={limits.oscillatorLength.min}
            max={limits.oscillatorLength.max}
            isInteger
            onChange={(length) => onChange({ ...target, length })}
          />
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    case 'macd':
      return (
        <>
          <PeriodField
            label={label('fast')}
            value={target.fastLength}
            limits={limits.oscillatorLength}
            onChange={(fastLength) => onChange({ ...target, fastLength })}
          />
          <PeriodField
            label={label('slow')}
            value={target.slowLength}
            limits={limits.oscillatorLength}
            onChange={(slowLength) => onChange({ ...target, slowLength })}
          />
          <PeriodField
            label={label('signal')}
            value={target.signalLength}
            limits={limits.oscillatorLength}
            onChange={(signalLength) => onChange({ ...target, signalLength })}
          />
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    case 'ichimokuCross':
      return (
        <>
          <NumberField
            label={label('conversion')}
            value={target.conversionPeriods}
            min={limits.ichimokuPeriods.min}
            max={limits.ichimokuPeriods.max}
            isInteger
            onChange={(conversionPeriods) =>
              onChange({ ...target, conversionPeriods })
            }
          />
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    default:
      return null
  }
}

function TargetFields({
  target,
  onChange
}: {
  target: ConditionTarget
  onChange: (target: ConditionTarget) => void
}) {
  const { t } = useLocale()
  const options = useStrategyOptions()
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
            min={options.limits.length.min}
            max={options.limits.length.max}
            isInteger
            onChange={(length) => onChange({ ...target, length })}
          />
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    case 'bollinger':
      return (
        <>
          <OptionSelect
            label={label('band')}
            value={target.band}
            options={options.bollingerBands}
            getLabel={(band) => t(`components.backtest.bollingerBands.${band}`)}
            onChange={(band) => onChange({ ...target, band })}
          />
          <PeriodField
            label={label('periods')}
            value={target.length}
            limits={options.limits.length}
            onChange={(length) => onChange({ ...target, length })}
          />
          <NumberField
            label={label('deviations')}
            isLabelInline
            value={target.multiplier}
            min={options.limits.multiplier.min}
            max={options.limits.multiplier.max}
            onChange={(multiplier) => onChange({ ...target, multiplier })}
          />
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    case 'ichimoku': {
      const periods = [
        ['conversion', 'conversionPeriods'],
        ['base', 'basePeriods'],
        ['leadingB', 'laggingPeriods'],
        ['displacement', 'displacement']
      ] as const

      return (
        <>
          <OptionSelect
            label={label('line')}
            value={target.line}
            options={options.ichimokuLines}
            getLabel={(line) => t(`components.backtest.ichimokuLines.${line}`)}
            onChange={(line) => onChange({ ...target, line })}
          />
          {periods.map(([name, key]) => (
            <PeriodField
              key={key}
              label={label(name)}
              value={target[key]}
              limits={options.limits.ichimokuPeriods}
              onChange={(value) => onChange({ ...target, [key]: value })}
            />
          ))}
          <TimeframeField
            value={target.timeframe}
            onChange={(timeframe) => onChange({ ...target, timeframe })}
          />
        </>
      )
    }
    case 'ichimokuCross':
      return (
        <PeriodField
          label={t('components.backtest.baseLine')}
          value={target.basePeriods}
          limits={options.limits.ichimokuPeriods}
          onChange={(basePeriods) => onChange({ ...target, basePeriods })}
        />
      )
    case 'rsi':
      return (
        <NumberField
          label={label('rsiLevel')}
          value={target.level}
          min={options.limits.oscillatorLevel.min}
          max={options.limits.oscillatorLevel.max}
          onChange={(level) => onChange({ ...target, level })}
        />
      )
    case 'macd':
      return (
        <OptionSelect
          label={label('target')}
          value={target.line}
          options={options.macdLines}
          getLabel={(line) => t(`components.backtest.macdLines.${line}`)}
          onChange={(line) => onChange({ ...target, line })}
        />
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
  const {
    comparisons,
    createPriceTarget,
    createTarget,
    getSubject,
    priceTargetTypes,
    subjects
  } = useStrategyOptions()
  const { problems } = useStrategyProblems()
  const { comparison, id, isRequired, target } = condition
  const subject = getSubject(target)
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
            label={label('subject')}
            value={subject}
            options={subjects}
            getLabel={(option) => t(`components.backtest.subjects.${option}`)}
            onChange={(option) =>
              update({ target: createTarget(option, comparison) })
            }
          />
          <SubjectFields
            key={subject}
            target={target}
            onChange={(next) => update({ target: next })}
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
          {subject === 'price' && (
            <OptionSelect
              label={label('target')}
              value={target.type as PriceTargetType}
              options={priceTargetTypes}
              getLabel={(type) => t(`components.backtest.targets.${type}`)}
              onChange={(type) =>
                update({ target: createPriceTarget(type, comparison) })
              }
            />
          )}
          <TargetFields
            key={`target-${target.type}`}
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
