import { type FormEvent, useState } from 'react'
import {
  useHasHistoryKey,
  useHistoryActions,
  useLocale
} from '@/modules/services'

const SIGN_UP_URL = 'https://twelvedata.com/pricing'

export default function HistoryKeyForm() {
  const { t } = useLocale()
  const hasKey = useHasHistoryKey()
  const { removeApiKey, setApiKey } = useHistoryActions()
  const [value, setValue] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()

    if (!value.trim()) return

    setApiKey(value)
    setValue('')
  }

  if (hasKey) {
    return (
      <p className="history-key-saved">
        {t('components.history.keySaved')}
        <button type="button" className="history-button" onClick={removeApiKey}>
          {t('components.history.removeKey')}
        </button>
      </p>
    )
  }

  return (
    <form className="history-key" onSubmit={handleSubmit}>
      <label className="history-field">
        <span>{t('components.history.key')}</span>
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <button type="submit" className="history-button">
        {t('components.history.saveKey')}
      </button>
      <p>
        {t('components.history.keyNote')}{' '}
        <a href={SIGN_UP_URL} target="_blank" rel="noreferrer">
          {t('components.history.getKey')}
        </a>
      </p>
    </form>
  )
}
