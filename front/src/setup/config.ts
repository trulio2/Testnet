import IoC from '@/modules/ioc'
import {
  type ILiveService,
  type IMarketService,
  type INotificationsService,
  type IPerformanceService,
  type ISessionService,
  type ITradingService,
  SERVICES
} from '@/types'

export async function init() {
  IoC.getOrCreateInstance<ISessionService>(SERVICES.SESSION).start(() => {
    IoC.getOrCreateInstance<IMarketService>(SERVICES.MARKET).start()
    IoC.getOrCreateInstance<ITradingService>(SERVICES.TRADING).start()
    IoC.getOrCreateInstance<INotificationsService>(
      SERVICES.NOTIFICATIONS
    ).start()
    IoC.getOrCreateInstance<IPerformanceService>(SERVICES.PERFORMANCE).start()
    IoC.getOrCreateInstance<ILiveService>(SERVICES.LIVE).start()
  })
}
