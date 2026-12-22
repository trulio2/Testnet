import {
  useLocale,
  useStrategyActions,
  useStrategyOptions,
  useStrategyProblems
} from '@/modules/services'
import type { StrategyRule, SymbolConfig } from '@/types'
import ConditionRow from './ConditionRow'
import NumberField from './NumberField'
import OptionSelect from './OptionSelect'

type Units = Pick<SymbolConfig, 'base' | 'quote'>

function SizeFields({ rule, units }: { rule: StrategyRule; units: Units }) {
  const { t } = useLocale()
  const { updateRule } = useStrategyActions()
  const { buySizes, sellSizes } = useStrategyOptions()
  const label = t('components.backtest.fields.size')
  const unitLabel = t('components.backtest.fields.sizeUnit')
  const getLabel = (type: string) =>
    t(`components.backtest.sizes.${type}`, { ...units })
  const { size } = rule
  const isPercent = size.type !== 'amount' && size.type !== 'quantity'

  return (
    <>
      <NumberField
        key={size.type}
        label={label}
        value={size.value}
        min={Number.MIN_VALUE}
        max={isPercent ? 100 : undefined}
        onChange={(value) =>
          updateRule(rule.id, { size: { ...size, value } as typeof size })
        }
      />
      {rule.side === 'buy' ? (
        <OptionSelect
          label={unitLabel}
          value={rule.size.type}
          options={Object.values(buySizes).map(({ type }) => type)}
          getLabel={getLabel}
          onChange={(type) => updateRule(rule.id, { size: buySizes[type] })}
        />
      ) : (
        <OptionSelect
          label={unitLabel}
          value={rule.size.type}
          options={Object.values(sellSizes).map(({ type }) => type)}
          getLabel={getLabel}
          onChange={(type) => updateRule(rule.id, { size: sellSizes[type] })}
        />
      )}
    </>
  )
}

export default function RuleCard({
  rule,
  number,
  units
}: {
  rule: StrategyRule
  number: number
  units: Units
}) {
  const { t } = useLocale()
  const { addCondition, removeRule, updateRule } = useStrategyActions()
  const { problems } = useStrategyProblems()
  const { conditions, id, minOptional, repeat, side } = rule
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.${key}`, values)
  const title = text(`ruleTitles.${side}`, { number })
  const optionalCount = conditions.filter((item) => !item.isRequired).length

  return (
    <section className={`strategy-rule ${side}`} aria-label={title}>
      <header>
        <h4>{title}</h4>
        <button
          type="button"
          className="strategy-remove"
          aria-label={text('removeRule', { title })}
          title={text('removeRule', { title })}
          onClick={() => removeRule(id)}
        >
          ×
        </button>
      </header>
      <ul>
        {conditions.map((condition) => (
          <ConditionRow key={condition.id} ruleId={id} condition={condition} />
        ))}
      </ul>
      {optionalCount > 0 && (
        <div className="strategy-line">
          <span>{text('atLeast')}</span>
          <NumberField
            // Follows changes made by adding or removing conditions.
            key={`${optionalCount}`}
            label={text('fields.minOptional')}
            value={minOptional}
            min={0}
            max={optionalCount}
            isInteger
            onChange={(value) => updateRule(id, { minOptional: value })}
          />
          <span>{text('ofOptional', { count: optionalCount })}</span>
        </div>
      )}
      <button
        type="button"
        className="history-button"
        onClick={() => addCondition(id)}
      >
        {text('addCondition')}
      </button>
      <div className="strategy-line strategy-action">
        <strong>{text(`sides.${side}`)}</strong>
        <SizeFields rule={rule} units={units} />
        <OptionSelect
          label={text('fields.repeat')}
          value={repeat.type}
          options={['once', 'every']}
          getLabel={(type) => text(`repeats.${type}`)}
          onChange={(type) =>
            updateRule(id, {
              repeat: type === 'once' ? { type } : { type, candles: 5 }
            })
          }
        />
        {repeat.type === 'every' && (
          <>
            <NumberField
              label={text('fields.candles')}
              value={repeat.candles}
              min={1}
              isInteger
              onChange={(candles) =>
                updateRule(id, { repeat: { type: 'every', candles } })
              }
            />
            <span>{text('candles')}</span>
          </>
        )}
      </div>
      {problems
        .filter((item) => item.ruleId === id && item.conditionId === undefined)
        .map(({ reason }) => (
          <p key={reason} className="strategy-problem">
            {text(`problems.${reason}`)}
          </p>
        ))}
    </section>
  )
}
