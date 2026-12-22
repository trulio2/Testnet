import type { OrderEvent } from './trading.types'

export type OrderNotification = OrderEvent & { id: number }

export interface NotificationsState {
  notifications: OrderNotification[]
  setNotifications(notifications: OrderNotification[]): void
}

export interface INotificationsService {
  start(): void
  getNotifications(): OrderNotification[]
  dismiss(id: number): void
}
