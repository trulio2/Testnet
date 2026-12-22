interface OptionSelectProps<T extends string> {
  label: string
  value: T
  options: T[]
  getLabel: (option: T) => string
  isDisabled?: (option: T) => boolean
  onChange: (value: T) => void
}

export default function OptionSelect<T extends string>({
  label,
  value,
  options,
  getLabel,
  isDisabled,
  onChange
}: OptionSelectProps<T>) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option} value={option} disabled={isDisabled?.(option)}>
          {getLabel(option)}
        </option>
      ))}
    </select>
  )
}
