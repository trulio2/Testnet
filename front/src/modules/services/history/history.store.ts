import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { HistorySelection, HistoryState } from '@/types'
import { getLastYears } from '@/utils'

export const historyStore = create<HistoryState>()(
  persist(
    (set) => ({
      apiKey: '',
      selection: {
        symbol: 'NVDAUSD',
        source: 'binance',
        timeframe: '1d',
        ...getLastYears(1, Date.now())
      },
      load: { status: 'idle' },
      setApiKey(apiKey) {
        set({ apiKey })
      },
      setSelection(selection) {
        set({ selection })
      },
      setLoad(load) {
        set({ load })
      }
    }),
    {
      name: 'history-storage',
      // Dates start over with each visit, or "the last year" would go stale.
      partialize: ({ apiKey, selection }) => ({
        apiKey,
        selection: {
          symbol: selection.symbol,
          source: selection.source,
          timeframe: selection.timeframe
        }
      }),
      merge(persisted, current) {
        const saved = persisted as
          { apiKey?: string; selection?: Partial<HistorySelection> } | undefined

        return {
          ...current,
          apiKey: saved?.apiKey ?? current.apiKey,
          selection: { ...current.selection, ...saved?.selection }
        }
      }
    }
  )
)
