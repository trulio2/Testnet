import { beforeEach, describe, expect, it } from 'vitest'
import type { ITradingService, Order, OrderEvent } from '@/types'
import NotificationsService, {
  MAX_NOTIFICATIONS
} from './notifications.service'
import { notificationsStore } from './notifications.store'

const placed = (id: number): OrderEvent => ({
  kind: 'placed',
  order: { id } as Order
})

function setup() {
  const listeners: ((event: OrderEvent) => void)[] = []
  const service = new NotificationsService({
    subscribeOrders(listener: (event: OrderEvent) => void) {
      listeners.push(listener)

      return () => {}
    }
  } as unknown as ITradingService)

  service.start()
  service.start()

  return {
    service,
    send: (event: OrderEvent) => listeners.forEach((listen) => listen(event))
  }
}

const read = () => notificationsStore.getState().notifications

describe('NotificationsService', () => {
  beforeEach(() => notificationsStore.setState({ notifications: [] }))

  it('adds one for each event, and removes the one dismissed', () => {
    const { send, service } = setup()

    send(placed(7))
    send(placed(7))
    expect(read()).toHaveLength(2)

    const [first, second] = read()

    service.dismiss(first.id)
    service.dismiss(first.id)
    expect(read()).toEqual([second])
  })

  it('keeps the newest ones', () => {
    const { send } = setup()

    for (let id = 1; id <= MAX_NOTIFICATIONS + 2; id++) send(placed(id))

    expect(read()).toHaveLength(MAX_NOTIFICATIONS)
    expect(read().at(-1)).toMatchObject(placed(MAX_NOTIFICATIONS + 2))
  })
})
