import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { JournalState, PerformancePricesState } from '@/types'
import { createJournal } from './performance.engine'

// Apart from the account, which is saved every few seconds while something is open.
// This only is when something was traded.
export const journalStore = create<JournalState>()(
  persist(
    (set) => ({
      journal: createJournal(),
      setJournal(journal) {
        set({ journal })
      }
    }),
    {
      name: 'journal-storage',
      version: 1,
      partialize: ({ journal }) => ({ journal })
    }
  )
)

export const performancePricesStore = create<PerformancePricesState>()(
  (set) => ({
    prices: { status: 'loading', timeframe: '1m', loadedAt: 0, candles: {} },
    setPrices(changes) {
      set(({ prices }) => ({ prices: { ...prices, ...changes } }))
    }
  })
)
