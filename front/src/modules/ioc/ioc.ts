// Imported by file, not through the services barrel: the barrel also exports
// hooks that call IoC at module load, which would make this a circular import.
import BacktestService from '@/modules/services/backtest/backtest.service'
import ChangelogRepository from '@/modules/services/changelog/changelog.repository'
import ChangelogService from '@/modules/services/changelog/changelog.service'
import HistoryRepository from '@/modules/services/history/history.repository'
import HistoryService from '@/modules/services/history/history.service'
import IndicatorsService from '@/modules/services/indicators/indicators.service'
import LiveService from '@/modules/services/live/live.service'
import LocaleService from '@/modules/services/locale/locale.service'
import MarketRepository from '@/modules/services/market/market.repository'
import MarketService from '@/modules/services/market/market.service'
import NotificationsService from '@/modules/services/notifications/notifications.service'
import PerformanceService from '@/modules/services/performance/performance.service'
import SessionService from '@/modules/services/session/session.service'
import TradingService from '@/modules/services/trading/trading.service'
import {
  type IChangelogRepository,
  type IHistoryRepository,
  type IHistoryService,
  type IMarketRepository,
  type IMarketService,
  type ITradingService,
  REPOSITORIES,
  SERVICES
} from '@/types'

class IoC {
  private instances: Record<string, unknown> = {}

  public getOrCreateInstance<T>(name: string): T {
    const instance = this.instances[name]

    if (instance) return instance as T

    let newInstance: unknown

    switch (name) {
      case SERVICES.BACKTEST:
        newInstance = new BacktestService(
          this.getOrCreateInstance<IHistoryService>(SERVICES.HISTORY)
        )
        break

      case SERVICES.CHANGELOG:
        newInstance = new ChangelogService(
          this.getOrCreateInstance<IChangelogRepository>(REPOSITORIES.CHANGELOG)
        )
        break
      case REPOSITORIES.CHANGELOG:
        newInstance = new ChangelogRepository()
        break

      case SERVICES.LIVE:
        newInstance = new LiveService(
          this.getOrCreateInstance<IMarketService>(SERVICES.MARKET),
          this.getOrCreateInstance<ITradingService>(SERVICES.TRADING)
        )
        break

      case SERVICES.LOCALE:
        newInstance = new LocaleService()
        break

      case SERVICES.MARKET:
        newInstance = new MarketService(
          this.getOrCreateInstance<IMarketRepository>(REPOSITORIES.MARKET)
        )
        break
      case REPOSITORIES.MARKET:
        newInstance = new MarketRepository()
        break

      case SERVICES.HISTORY:
        newInstance = new HistoryService(
          this.getOrCreateInstance<IHistoryRepository>(REPOSITORIES.HISTORY),
          this.getOrCreateInstance<IMarketService>(SERVICES.MARKET)
        )
        break
      case REPOSITORIES.HISTORY:
        newInstance = new HistoryRepository()
        break

      case SERVICES.INDICATORS:
        newInstance = new IndicatorsService(
          this.getOrCreateInstance<IMarketService>(SERVICES.MARKET)
        )
        break

      case SERVICES.NOTIFICATIONS:
        newInstance = new NotificationsService(
          this.getOrCreateInstance<ITradingService>(SERVICES.TRADING)
        )
        break

      case SERVICES.PERFORMANCE:
        newInstance = new PerformanceService(
          this.getOrCreateInstance<IMarketService>(SERVICES.MARKET),
          this.getOrCreateInstance<ITradingService>(SERVICES.TRADING)
        )
        break

      case SERVICES.SESSION:
        newInstance = new SessionService()
        break

      case SERVICES.TRADING:
        newInstance = new TradingService(
          this.getOrCreateInstance<IMarketService>(SERVICES.MARKET)
        )
        break
      default:
        break
    }

    this.instances[name] = newInstance

    return newInstance as T
  }

  public cleanUp(name: string): void {
    delete this.instances[name]
  }
}

export default new IoC()
