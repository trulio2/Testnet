import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  OrderDraft,
  ProcessedTimes,
  SymbolId,
  TradingAccount,
  TradingAccountV1,
  TradingAccountV2,
  TradingAccountV3,
  TradingAccountV4,
  TradingAccountV5,
  TradingState
} from '@/types'
import {
  addMissingSymbols,
  createAccount,
  migrateAccountFromV1,
  migrateAccountFromV2,
  migrateAccountFromV3,
  migrateAccountFromV4,
  migrateAccountFromV5
} from './trading.engine'

export const tradingStore = create<TradingState>()(
  persist(
    (set) => ({
      account: createAccount(Date.now()),
      drafts: {},
      processedAt: { spot: 0, futures: 0 },
      setAccount(account: TradingAccount) {
        set({ account })
      },
      setProcessedAt(times: Partial<ProcessedTimes>) {
        set((state) => ({ processedAt: { ...state.processedAt, ...times } }))
      },
      setDraft(symbol: SymbolId, draft: OrderDraft) {
        set((state) => ({ drafts: { ...state.drafts, [symbol]: draft } }))
      }
    }),
    {
      name: 'trading-storage',
      version: 7,
      migrate(persisted, version) {
        const { lastProcessedAt = 0, ...state } = persisted as Omit<
          TradingState,
          'account'
        > & {
          account: unknown
          // One time for every feed, before version 7.
          lastProcessedAt?: number
        }
        const now = Date.now()
        const v2 =
          version < 2
            ? migrateAccountFromV1(state.account as TradingAccountV1, now)
            : (state.account as TradingAccountV2)
        const v3 =
          version < 3
            ? migrateAccountFromV2(v2, now)
            : (state.account as TradingAccountV3)

        const v4 =
          version < 4
            ? migrateAccountFromV3(v3)
            : (state.account as TradingAccountV4)

        const v5 =
          version < 5
            ? migrateAccountFromV4(v4)
            : (state.account as TradingAccountV5)

        const v6 =
          version < 6
            ? migrateAccountFromV5(v5)
            : (state.account as TradingAccount)

        return {
          ...state,
          account: v6,
          processedAt: { spot: lastProcessedAt, futures: lastProcessedAt }
        }
      },
      // Runs on every load rather than as a migration, so adding a symbol needs no
      // new version.
      merge(persisted, current) {
        const state = persisted as Partial<TradingState> | undefined

        return {
          ...current,
          ...state,
          account: addMissingSymbols(state?.account ?? current.account)
        }
      },
      partialize: (state) => ({
        account: state.account,
        processedAt: state.processedAt
      })
    }
  )
)
