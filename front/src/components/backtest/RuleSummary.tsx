import { useRuleLabel } from '@/modules/services'
import type { StrategyRule, SymbolId } from '@/types'

// A strategy in words, one line per rule.
export default function RuleSummary({
  rules,
  symbol
}: {
  rules: StrategyRule[]
  symbol: SymbolId
}) {
  const getRuleLabel = useRuleLabel(symbol)

  return (
    <ul className="strategy-summary">
      {rules.map((rule) => (
        <li key={rule.id}>{getRuleLabel(rule)}</li>
      ))}
    </ul>
  )
}
