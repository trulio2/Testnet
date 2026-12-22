import { useEffect, useState } from 'react'
import {
  useIsPageHidden,
  useLocale,
  useMoneyFormat,
  useNotifications,
  useSymbol
} from '@/modules/services'
import type { OrderNotification } from '@/types'

const VISIBLE_MS = 6_000

function NotificationRow({
  notification,
  isHeld,
  onDismiss
}: {
  notification: OrderNotification
  isHeld: boolean
  onDismiss: (id: number) => void
}) {
  const { id, kind } = notification
  const item = kind === 'filled' ? notification.fill : notification.order
  const realizedPnl = kind === 'filled' ? notification.fill.realizedPnl : 0
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(item.symbol)
  const { formatSignedMoney } = useMoneyFormat()
  const type = item.isStop ? 'stop' : kind === 'filled' ? 'order' : 'limit'

  useEffect(() => {
    if (isHeld) return

    const timer = setTimeout(() => onDismiss(id), VISIBLE_MS)

    return () => clearTimeout(timer)
  }, [id, isHeld, onDismiss])

  return (
    <li className={`notification notification-${item.side}`}>
      <div>
        <strong>{t(`components.notifications.${kind}.${type}`)}</strong>
        <p>
          {t(`components.notifications.${kind}.${item.side}`, {
            qty: formatQty(item.qty),
            base: config.base,
            price: formatPrice(item.price),
            quote: config.quote
          })}
        </p>
        <small>
          {config.label} · {t(`components.ordersPanel.${item.market}`)}
          {realizedPnl !== 0 && (
            <>
              {' · '}
              {t('components.ordersPanel.realizedPnl')}{' '}
              <span className={realizedPnl > 0 ? 'pnl-up' : 'pnl-down'}>
                {formatSignedMoney(realizedPnl)} {config.quote}
              </span>
            </>
          )}
        </small>
      </div>
      <button
        type="button"
        aria-label={t('components.notifications.dismiss')}
        onClick={() => onDismiss(id)}
      >
        ×
      </button>
    </li>
  )
}

export default function Notifications() {
  const { t } = useLocale()
  const { notifications, dismiss } = useNotifications()
  const isPageHidden = useIsPageHidden()
  const [isHovered, setIsHovered] = useState(false)

  // Always there, so screen readers notice when something is added to it.
  return (
    <ul
      className="notifications"
      role="log"
      aria-label={t('components.notifications.title')}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {notifications.map((notification) => (
        <NotificationRow
          key={notification.id}
          notification={notification}
          // They wait while being read, and for the user to come back to the tab.
          isHeld={isHovered || isPageHidden}
          onDismiss={dismiss}
        />
      ))}
    </ul>
  )
}
