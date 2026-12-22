import type { HistoryFailure } from '@/types'

// `minuteLimit` passes by itself, so the service waits instead of failing.
export default class HistoryError extends Error {
  constructor(public reason: HistoryFailure | 'minuteLimit') {
    super(`Price history request failed: ${reason}`)
  }
}
