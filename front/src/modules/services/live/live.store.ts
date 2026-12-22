import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { LiveState } from '@/types'

export const liveStore = create<LiveState>()(
  persist(
    (set) => ({
      runs: [],
      health: {},
      setRuns(runs) {
        set({ runs })
      },
      setHealth(id, health) {
        set((state) => ({ health: { ...state.health, [id]: health } }))
      }
    }),
    {
      name: 'live-strategies-storage',
      version: 1,
      partialize: ({ runs }) => ({ runs })
    }
  )
)
