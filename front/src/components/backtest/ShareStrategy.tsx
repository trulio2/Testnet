import { useState, type ReactNode } from 'react'
import {
  useLocale,
  useStrategyActions,
  useStrategyProblems
} from '@/modules/services'

type Copied = { version: string; link: string; isCopied: boolean }

// The last of the strategy's buttons, with its message in a row of its own.
export default function ShareStrategy({
  children,
  version
}: {
  children: ReactNode
  // Changes with the strategy, so the message about an old link goes away.
  version: string
}) {
  const { t } = useLocale()
  const { copyShareLink } = useStrategyActions()
  const { problems } = useStrategyProblems()
  const [copied, setCopied] = useState<Copied | null>(null)
  const text = (key: string) => t(`components.backtest.share.${key}`)

  return (
    <>
      <div className="strategy-line">
        {children}
        <button
          type="button"
          className="history-button"
          disabled={problems.length > 0}
          title={problems.length > 0 ? text('fixFirst') : undefined}
          onClick={() =>
            void copyShareLink().then((result) =>
              setCopied({ ...result, version })
            )
          }
        >
          {text('button')}
        </button>
      </div>
      {copied?.version === version && (
        <div className="strategy-share" role="status">
          <p>{text(copied.isCopied ? 'copied' : 'copyYourself')}</p>
          {!copied.isCopied && (
            <input
              readOnly
              aria-label={text('link')}
              value={copied.link}
              onFocus={(event) => event.target.select()}
            />
          )}
        </div>
      )}
    </>
  )
}
