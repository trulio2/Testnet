import { useState } from 'react'
import {
  useIndicatorActions,
  useIndicatorLabel,
  useIndicatorLegendCollapsed,
  useIndicators,
  useLocale
} from '@/modules/services'
import type { Indicator } from '@/types'
import IndicatorSettingsDialog from './IndicatorSettingsDialog'

function getSwatchColor(indicator: Indicator) {
  switch (indicator.type) {
    case 'movingAverage':
      return indicator.settings.color
    case 'bollinger':
      return indicator.settings.basisColor
    case 'ichimoku':
      return indicator.settings.conversionColor
    case 'rsi':
      return indicator.settings.color
    case 'macd':
      return indicator.settings.macdColor
    default:
      return indicator.settings.levels.P.color
  }
}

export default function IndicatorLegend() {
  const { t } = useLocale()
  const indicators = useIndicators()
  const getLabel = useIndicatorLabel()
  const isCollapsed = useIndicatorLegendCollapsed()
  const {
    removeIndicator,
    setAllIndicatorsVisible,
    setIndicatorVisible,
    setLegendCollapsed
  } = useIndicatorActions()
  const [editingId, setEditingId] = useState<number | null>(null)

  const editing = indicators.find((indicator) => indicator.id === editingId)

  if (indicators.length === 0) return null

  const anyVisible = indicators.some((indicator) => indicator.visible)

  return (
    <>
      <div className="indicator-legend">
        <div className="indicator-legend-bar">
          <button
            type="button"
            aria-expanded={!isCollapsed}
            onClick={() => setLegendCollapsed(!isCollapsed)}
          >
            {isCollapsed
              ? t('components.indicators.showList', {
                  count: indicators.length
                })
              : t('components.indicators.hideList')}
          </button>
          <button
            type="button"
            onClick={() => setAllIndicatorsVisible(!anyVisible)}
          >
            {t(`components.indicators.${anyVisible ? 'hideAll' : 'showAll'}`)}
          </button>
        </div>
        {!isCollapsed && (
          <ul>
            {indicators.map((indicator) => (
              <li
                key={indicator.id}
                className={indicator.visible ? undefined : 'is-hidden'}
              >
                <span
                  className="indicator-swatch"
                  style={{ background: getSwatchColor(indicator) }}
                />
                <span className="indicator-label">{getLabel(indicator)}</span>
                <button
                  type="button"
                  aria-pressed={!indicator.visible}
                  onClick={() =>
                    setIndicatorVisible(indicator.id, !indicator.visible)
                  }
                >
                  {t(
                    `components.indicators.${indicator.visible ? 'hide' : 'show'}`
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(indicator.id)}
                >
                  {t('components.indicators.settings')}
                </button>
                <button
                  type="button"
                  onClick={() => removeIndicator(indicator.id)}
                >
                  {t('components.indicators.remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && (
        <IndicatorSettingsDialog
          key={editing.id}
          indicator={editing}
          onClose={() => setEditingId(null)}
        />
      )}
    </>
  )
}
