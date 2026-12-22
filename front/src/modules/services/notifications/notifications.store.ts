import { create } from 'zustand'
import type { NotificationsState } from '@/types'

export const notificationsStore = create<NotificationsState>()((set) => ({
  notifications: [],
  setNotifications(notifications) {
    set({ notifications })
  }
}))
