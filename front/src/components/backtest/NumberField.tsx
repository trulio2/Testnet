import { useState } from 'react'
import { useMoneyFormat } from '@/modules/services'

interface NumberFieldProps {
  label: string
  // Shows the label above the input instead of only naming it for screen readers.
  isLabelVisible?: boolean
  // Shows it in front of the input, for lines with several numbers.
  isLabelInline?: boolean
  value: number | null
  min?: number
  max?: number
  isInteger?: boolean
  placeholder?: string
  onChange: (value: number) => void
  // When given, the field can be left empty.
  onClear?: () => void
}

const toText = (value: number | null) => (value === null ? '' : String(value))

// Saves each valid number as it's typed, and goes back to the last one on leaving.
export default function NumberField({
  label,
  isLabelVisible = false,
  isLabelInline = false,
  value,
  min = -Infinity,
  max = Infinity,
  isInteger = false,
  placeholder,
  onChange,
  onClear
}: NumberFieldProps) {
  const { parseDecimal } = useMoneyFormat()
  const [text, setText] = useState(() => toText(value))
  const isCleared = onClear !== undefined && text.trim() === ''
  const isValid = (parsed: number) =>
    Number.isFinite(parsed) &&
    parsed >= min &&
    parsed <= max &&
    (!isInteger || Number.isInteger(parsed))

  const handleChange = (next: string) => {
    const parsed = parseDecimal(next)

    setText(next)

    if (onClear && next.trim() === '') onClear()
    else if (isValid(parsed)) onChange(parsed)
  }

  const input = (
    <input
      className="strategy-number"
      inputMode={min < 0 ? 'text' : isInteger ? 'numeric' : 'decimal'}
      autoComplete="off"
      placeholder={placeholder}
      aria-label={isLabelVisible || isLabelInline ? undefined : label}
      aria-invalid={!isCleared && !isValid(parseDecimal(text))}
      value={text}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={() => setText(toText(value))}
    />
  )

  if (!isLabelVisible && !isLabelInline) return input

  return (
    <label className={isLabelInline ? 'strategy-inline' : 'history-field'}>
      <span>{label}</span>
      {input}
    </label>
  )
}
