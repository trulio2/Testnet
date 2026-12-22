import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  useLastPrice,
  useLocale,
  useSymbol,
  useSymbols
} from '@/modules/services'
import type { SymbolId } from '@/types'

function SymbolTab({ symbol, active }: { symbol: SymbolId; active: boolean }) {
  const { config, formatPrice } = useSymbol(symbol)
  const lastPrice = useLastPrice(symbol)
  const linkRef = useRef<HTMLAnchorElement>(null)

  // The tabs scroll sideways when they don't fit, so the open one is kept in view.
  useEffect(() => {
    if (active) {
      linkRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [active])

  return (
    <Link
      ref={linkRef}
      to={`/${symbol}`}
      className={`symbol-tab${active ? ' active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <span className="symbol-tab-label">{config.label}</span>
      <span className="symbol-tab-price">
        {lastPrice === undefined ? '—' : formatPrice(lastPrice)}
      </span>
    </Link>
  )
}

export default function TickerBar({ symbol }: { symbol: SymbolId }) {
  const { t } = useLocale()
  const { symbols } = useSymbols()

  return (
    <nav className="symbol-tabs" aria-label={t('components.ticker.symbols')}>
      {symbols.map(({ id }) => (
        <SymbolTab key={id} symbol={id} active={id === symbol} />
      ))}
    </nav>
  )
}
