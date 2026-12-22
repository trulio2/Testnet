import { useSyncExternalStore } from 'react'
import IoC from '@/modules/ioc'
import { type INotificationsService, SERVICES } from '@/types'

const notificationsService = IoC.getOrCreateInstance<INotificationsService>(
  SERVICES.NOTIFICATIONS
)

const dismiss = (id: number) => notificationsService.dismiss(id)

export function useNotifications() {
  return { notifications: notificationsService.getNotifications(), dismiss }
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener)

  return () => document.removeEventListener('visibilitychange', listener)
}

export function useIsPageHidden() {
  return useSyncExternalStore(subscribeVisibility, () => document.hidden)
}
