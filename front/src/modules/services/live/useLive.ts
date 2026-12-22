import IoC from '@/modules/ioc'
import {
  type IBacktestService,
  type IHistoryService,
  type ILiveService,
  type IMarketService,
  type LiveStrategy,
  SERVICES,
  type StartLiveResult
} from '@/types'
import { formatUtcDateTime } from '@/utils'
import { useStrategyLabel } from '../backtest/useBacktest'
import { getLiveValue, getStepMs } from './live.engine'

const backtestService = IoC.getOrCreateInstance<IBacktestService>(
  SERVICES.BACKTEST
)
const historyService = IoC.getOrCreateInstance<IHistoryService>(
  SERVICES.HISTORY
)
const liveService = IoC.getOrCreateInstance<ILiveService>(SERVICES.LIVE)
const marketService = IoC.getOrCreateInstance<IMarketService>(SERVICES.MARKET)

const liveActions = {
  stop: (id: number) => liveService.stopStrategy(id, false),
  stopAndSell: (id: number) => liveService.stopStrategy(id, true),
  remove: (id: number) => liveService.removeStrategy(id)
}

export function useLiveActions() {
  return liveActions
}

// The newest first, with the ones still running before the rest.
export function useLiveStrategies() {
  return [...liveService.getRuns()].sort(
    (a, b) =>
      Number(a.stopped !== null) - Number(b.stopped !== null) || b.id - a.id
  )
}

// Starts the strategy being edited, on the symbol and candle size selected for it.
export function useStartLive() {
  const active = backtestService.getActiveStrategy()
  const { symbol, timeframe } = historyService.getSelection()

  return (): StartLiveResult =>
    liveService.startStrategy(active, symbol, timeframe)
}

export function useLiveStrategy(run: LiveStrategy) {
  const getLabel = useStrategyLabel()
  const markPrice = marketService.getMarkPrice(run.symbol)
  const health = liveService.getHealth(run.id)

  return {
    label: getLabel(run),
    ...getLiveValue(run, markPrice),
    isFailed: run.stopped === null && health?.status === 'failed',
    missing: run.stopped === null ? (health?.missing ?? []) : [],
    nextCheckAt: run.checkedUntil + getStepMs(run),
    formatDateTime: formatUtcDateTime
  }
}
