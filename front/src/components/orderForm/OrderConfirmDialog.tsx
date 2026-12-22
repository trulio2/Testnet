import { useEffect, useRef } from 'react'
import {
  useLeverage,
  useLocale,
  useMoneyFormat,
  useOrderPreview,
  useOrderRejectionLabel,
  useSymbol
} from '@/modules/services'
import type { OrderRequest } from '@/types'

interface OrderConfirmDialogProps {
  request: OrderRequest
  title?: string
  onConfirm: () => void
  onCancel: () => void
}

export default function OrderConfirmDialog({
  request,
  title,
  onConfirm,
  onCancel
}: OrderConfirmDialogProps) {
  const { exits, isReduceOnly, market, price, side, symbol, type } = request
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(symbol)
  const { formatMoney } = useMoneyFormat()
  const { leverage } = useLeverage(symbol)
  const getRejectionLabel = useOrderRejectionLabel(symbol)
  const preview = useOrderPreview(request)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const label = (key: string) => t(`components.orderConfirm.${key}`)
  const isSpot = market === 'spot'

  useEffect(() => {
    const dialog = dialogRef.current

    if (dialog && !dialog.open) dialog.showModal()

    confirmRef.current?.focus()

    return () => dialog?.close()
  }, [])

  const withQuote = (value: string) => `${value} ${config.quote}`
  const estimate = (format: (value: number) => string, value?: number) =>
    value === undefined ? '—' : withQuote(format(value))
  const details = preview.ok ? preview : undefined
  const rows: [string, string | false | undefined][] = [
    [t('components.ordersPanel.symbol'), config.label],
    [
      t('components.orderForm.mode'),
      isSpot
        ? t('components.ordersPanel.spot')
        : `${t('components.ordersPanel.margin')} ${leverage}x`
    ],
    [t('components.orderForm.type'), t(`components.orderForm.${type}`)],
    [
      t('components.ordersPanel.size'),
      `${formatQty(details?.qty ?? request.qty)} ${config.base}`
    ],
    [
      label(type === 'stop' ? 'triggerPrice' : 'limitPrice'),
      type !== 'market' && price !== undefined && withQuote(formatPrice(price))
    ],
    [
      label('estimatedPrice'),
      (type === 'market' || details?.isImmediate) &&
        estimate(formatPrice, details?.price)
    ],
    [
      t('components.orderForm.orderValue'),
      estimate(formatMoney, details?.value)
    ],
    [
      t('components.orderForm.margin'),
      !isSpot &&
        !isReduceOnly &&
        estimate(formatMoney, details && details.value / leverage)
    ],
    [label('estimatedFee'), estimate(formatMoney, details?.fee)],
    [
      t('components.orderForm.stopLoss'),
      exits?.stopLoss !== undefined && withQuote(formatPrice(exits.stopLoss))
    ],
    [
      t('components.orderForm.takeProfit'),
      exits?.takeProfit !== undefined &&
        withQuote(formatPrice(exits.takeProfit))
    ],
    [t('components.ordersPanel.reduceOnly'), isReduceOnly && label('yes')],
    [
      label('liquidationPrice'),
      details?.liquidationPrice !== undefined &&
        withQuote(formatPrice(details.liquidationPrice))
    ]
  ]

  return (
    <dialog
      ref={dialogRef}
      className="order-confirm"
      aria-labelledby="order-confirm-title"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <h2 id="order-confirm-title">
        {title ?? label('title')}
        <span className={side === 'buy' ? 'pnl-up' : 'pnl-down'}>
          {t(
            `components.orderForm.${side}${isSpot || isReduceOnly ? 'Spot' : ''}`
          )}
        </span>
      </h2>
      <dl>
        {rows.map(
          ([name, value]) =>
            value && (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            )
        )}
      </dl>
      {!preview.ok && (
        <p className="order-feedback order-feedback-error" role="alert">
          {getRejectionLabel(preview.reason)}
        </p>
      )}
      <footer>
        <button type="button" onClick={onCancel}>
          {label('cancel')}
        </button>
        <button
          ref={confirmRef}
          type="button"
          className={`order-submit order-submit-${side}`}
          disabled={!preview.ok}
          // Holding Enter on the buy button would otherwise confirm it too.
          onKeyDown={(event) => event.repeat && event.preventDefault()}
          onClick={onConfirm}
        >
          {label(side === 'buy' ? 'confirmBuy' : 'confirmSell')}
        </button>
      </footer>
    </dialog>
  )
}
