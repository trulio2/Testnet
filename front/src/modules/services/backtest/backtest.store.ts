import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BacktestState } from '@/types'
import { createSavedStrategy } from './backtest.strategies'

export const backtestStore = create<BacktestState>()(
  persist(
    (set) => ({
      strategies: [createSavedStrategy(1, 'weeklyPivots')],
      activeId: 1,
      run: { status: 'idle' },
      pastRuns: [],
      setStrategies(strategies, activeId) {
        set({ strategies, activeId })
      },
      setRun(run) {
        set({ run })
      },
      setPastRuns(pastRuns) {
        set({ pastRuns })
      }
    }),
    {
      name: 'backtest-storage',
      version: 1,
      // Results hold every candle, and running again takes a moment.
      partialize: ({ activeId, pastRuns, strategies }) => ({
        activeId,
        pastRuns,
        strategies
      })
    }
  )
)
