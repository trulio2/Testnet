import type {
  INotificationsService,
  ITradingService,
  OrderNotification
} from '@/types'
import { notificationsStore } from './notifications.store'

// Older ones make room, since every order and fill is also listed under the chart.
export const MAX_NOTIFICATIONS = 4

export default class NotificationsService implements INotificationsService {
  private started = false
  private nextId = 1

  constructor(private tradingService: ITradingService) {}

  public start(): void {
    if (this.started) return

    this.started = true

    this.tradingService.subscribeOrders((event) => {
      const { notifications, setNotifications } = notificationsStore.getState()

      setNotifications(
        [...notifications, { ...event, id: this.nextId++ }].slice(
          -MAX_NOTIFICATIONS
        )
      )
    })
  }

  public getNotifications(): OrderNotification[] {
    return notificationsStore((state) => state.notifications)
  }

  public dismiss(id: number): void {
    const { notifications, setNotifications } = notificationsStore.getState()

    setNotifications(
      notifications.filter((notification) => notification.id !== id)
    )
  }
}
