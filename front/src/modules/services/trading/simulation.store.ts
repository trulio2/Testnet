import { create } from 'zustand'
import type { MarketFeed, SimulationRun } from '@/types'

interface SimulationState {
  run: SimulationRun | null
  // Feeds whose missed time couldn't be loaded and that trading went on without.
  pausedFeeds: MarketFeed[]
  setRun: (run: SimulationRun | null) => void
  setPausedFeeds: (feeds: MarketFeed[]) => void
}

export const simulationStore = create<SimulationState>()((set) => ({
  run: null,
  pausedFeeds: [],
  setRun(run: SimulationRun | null) {
    set({ run })
  },
  setPausedFeeds(pausedFeeds: MarketFeed[]) {
    set({ pausedFeeds })
  }
}))
