import { Fragment, useState } from 'react'
import {
  useHistorySelection,
  useLocale,
  useStrategies,
  useStrategyActions,
  useStrategyOptions,
  useStrategyProblems,
  useSymbol
} from '@/modules/services'
import type { TradeSide } from '@/types'
import RuleCard from './RuleCard'
import ShareStrategy from './ShareStrategy'

const SIDES: TradeSide[] = ['buy', 'sell']

function StrategyPicker() {
  const { t } = useLocale()
  const { active, activeLabel, strategies } = useStrategies()
  const { maxNameLength, templates } = useStrategyOptions()
  const { symbol, timeframe } = useHistorySelection()
  // A copied link is about this exact strategy.
  const version = JSON.stringify([active, symbol, timeframe])
  const {
    addStrategy,
    deleteStrategy,
    duplicateStrategy,
    renameStrategy,
    selectStrategy
  } = useStrategyActions()
  const [isChoosing, setIsChoosing] = useState(false)
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`components.backtest.${key}`, values)

  const handleDelete = () => {
    if (window.confirm(text('deleteConfirm', { name: activeLabel }))) {
      deleteStrategy()
    }
  }

  return (
    <>
      <div className="strategy-picker">
        <label className="history-field">
          <span>{text('saved')}</span>
          <select
            value={active.id}
            onChange={(event) => selectStrategy(Number(event.target.value))}
          >
            {strategies.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="history-field">
          <span>{text('name')}</span>
          <input
            autoComplete="off"
            maxLength={maxNameLength}
            placeholder={activeLabel}
            value={active.name}
            onChange={(event) => renameStrategy(event.target.value)}
          />
        </label>
        <ShareStrategy version={version}>
          <button
            type="button"
            className="history-button"
            aria-expanded={isChoosing}
            onClick={() => setIsChoosing(!isChoosing)}
          >
            {text('new')}
          </button>
          <button
            type="button"
            className="history-button"
            onClick={() =>
              duplicateStrategy(text('copyName', { name: activeLabel }))
            }
          >
            {text('duplicate')}
          </button>
          <button
            type="button"
            className="history-button"
            onClick={handleDelete}
          >
            {text('delete')}
          </button>
        </ShareStrategy>
      </div>
      {isChoosing && (
        <div
          className="strategy-templates"
          role="group"
          aria-label={text('chooseTemplate')}
        >
          {templates.map((template) => (
            <button
              key={template}
              type="button"
              className="history-button"
              onClick={() => {
                addStrategy(template)
                setIsChoosing(false)
              }}
            >
              <strong>{text(`templates.${template}`)}</strong>
              <span>{text(`templateNotes.${template}`)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export default function StrategyBuilder() {
  const { t } = useLocale()
  const { active } = useStrategies()
  const { problems } = useStrategyProblems()
  const { addRule } = useStrategyActions()
  const { symbol } = useHistorySelection()
  const { config } = useSymbol(symbol)
  const text = (key: string) => t(`components.backtest.${key}`)

  return (
    <section
      className="history-panel strategy-builder"
      aria-label={text('strategy')}
    >
      <h2>{text('strategy')}</h2>
      <StrategyPicker />
      {/* Keyed by strategy so no field keeps what was typed for another one. */}
      <Fragment key={active.id}>
        {SIDES.map((side) => {
          const rules = active.strategy.rules.filter(
            (rule) => rule.side === side
          )

          return (
            <div key={side} className="strategy-side">
              <h3>{text(`sideTitles.${side}`)}</h3>
              {rules.map((rule, index) => (
                <Fragment key={rule.id}>
                  {index > 0 && <p className="strategy-or">{text('or')}</p>}
                  <RuleCard rule={rule} number={index + 1} units={config} />
                </Fragment>
              ))}
              {side === 'buy' &&
                problems.some(({ reason }) => reason === 'noBuyRule') && (
                  <p className="strategy-problem">
                    {text('problems.noBuyRule')}
                  </p>
                )}
              <button
                type="button"
                className="history-button"
                onClick={() => addRule(side)}
              >
                {text(`addRule.${side}`)}
              </button>
            </div>
          )
        })}
      </Fragment>
      <p>{text('timingNote')}</p>
    </section>
  )
}
