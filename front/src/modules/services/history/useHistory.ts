import IoC from '@/modules/ioc'
import {
  type HistorySelection,
  type IHistoryService,
  type IMarketService,
  SERVICES,
  type SymbolId
} from '@/types'
import { formatCandleTime, HISTORY_YEARS, toIsoDate } from '@/utils'

const historyService = IoC.getOrCreateInstance<IHistoryService>(
  SERVICES.HISTORY
)
const marketService = IoC.getOrCreateInstance<IMarketService>(SERVICES.MARKET)

const historyActions = {
  updateSelection: (changes: Partial<HistorySelection>) =>
    historyService.updateSelection(changes),
  selectLastYears: (years: number) => historyService.selectLastYears(years),
  setApiKey: (apiKey: string) => historyService.setApiKey(apiKey),
  removeApiKey: () => historyService.removeApiKey(),
  load: () => historyService.load(),
  cancelLoad: () => historyService.cancelLoad()
}

const historyConfig = {
  timeframes: marketService.getTimeframes(),
  years: HISTORY_YEARS,
  getSources: (symbol: SymbolId) => historyService.getSources(symbol),
  formatDate: toIsoDate,
  formatCandleTime
}

export function useHistoryActions() {
  return historyActions
}

export function useHistoryConfig() {
  return historyConfig
}

export function useHistorySelection() {
  return historyService.getSelection()
}

export function useHistoryLoad() {
  return historyService.getLoad()
}

export function useHasHistoryKey() {
  return historyService.hasApiKey()
}
