import { useState } from 'react'
import {
  useFills,
  useLiveActions,
  useLiveStrategies,
  useLiveStrategy,
  useLocale,
  useOpenOrders,
  useOrderTypeLabel,
  usePositions,
  useSpotHoldings,
  useSymbol,
  useTradingActions,
  useMoneyFormat
} from '@/modules/services'
import type {
  Fill,
  LiveStrategy,
  Order,
  OrderRequest,
  PositionView,
  SpotHoldingView,
  SymbolId
} from '@/types'
import OrderConfirmDialog from '../orderForm/OrderConfirmDialog'

type PanelTab = 'positions' | 'spot' | 'orders' | 'fills' | 'strategies'

function getPnlClass(value: number) {
  if (value === 0) return undefined

  return value > 0 ? 'pnl-up' : 'pnl-down'
}

function PositionRow({
  position,
  onClose
}: {
  position: PositionView
  onClose: (symbol: SymbolId) => void
}) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(position.symbol)
  const { formatSignedMoney } = useMoneyFormat()
  const isLong = position.qty > 0

  return (
    <tr>
      <td>{config.label}</td>
      <td className={isLong ? 'pnl-up' : 'pnl-down'}>
        {t(`components.ordersPanel.${isLong ? 'long' : 'short'}`)}
      </td>
      <td>{formatQty(Math.abs(position.qty))}</td>
      <td>{formatPrice(position.avgEntry)}</td>
      <td>
        {position.markPrice === undefined
          ? '—'
          : formatPrice(position.markPrice)}
      </td>
      <td>
        {position.liquidationPrice === undefined
          ? '—'
          : formatPrice(position.liquidationPrice)}
      </td>
      <td className={getPnlClass(position.unrealizedPnl)}>
        {formatSignedMoney(position.unrealizedPnl)} {config.quote}
      </td>
      <td>
        <button
          type="button"
          className="panel-action"
          onClick={() => onClose(position.symbol)}
        >
          {t('components.ordersPanel.close')}
        </button>
      </td>
    </tr>
  )
}

function SpotRow({
  holding,
  onSell
}: {
  holding: SpotHoldingView
  onSell: (symbol: SymbolId) => void
}) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty } = useSymbol(holding.symbol)
  const { formatMoney, formatSignedMoney } = useMoneyFormat()

  return (
    <tr>
      <td>{config.label}</td>
      <td>
        {formatQty(holding.qty)} {config.base}
      </td>
      <td>{formatQty(holding.availableQty)}</td>
      <td>{formatPrice(holding.avgCost)}</td>
      <td>
        {holding.markPrice === undefined ? '—' : formatPrice(holding.markPrice)}
      </td>
      <td>
        {holding.value === undefined
          ? '—'
          : `${formatMoney(holding.value)} ${config.quote}`}
      </td>
      <td className={getPnlClass(holding.unrealizedPnl)}>
        {formatSignedMoney(holding.unrealizedPnl)} {config.quote}
      </td>
      <td>
        <button
          type="button"
          className="panel-action"
          disabled={holding.availableQty <= 0}
          onClick={() => onSell(holding.symbol)}
        >
          {t('components.ordersPanel.sellAll')}
        </button>
      </td>
    </tr>
  )
}

function OrderRow({ order }: { order: Order }) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty, formatTime } = useSymbol(order.symbol)
  const { cancelOrder } = useTradingActions()
  const getTypeLabel = useOrderTypeLabel()
  const { stopLoss, takeProfit } = order.exits ?? {}
  const notes = [
    order.isReduceOnly &&
      order.exitGroup === undefined &&
      t('components.ordersPanel.reduceOnly'),
    stopLoss !== undefined &&
      `${t('components.ordersPanel.types.stopLoss')} ${formatPrice(stopLoss)}`,
    takeProfit !== undefined &&
      `${t('components.ordersPanel.types.takeProfit')} ${formatPrice(takeProfit)}`
  ].filter(Boolean)

  return (
    <tr>
      <td>{config.label}</td>
      <td>{t(`components.ordersPanel.${order.market}`)}</td>
      <td>
        {getTypeLabel(order)}
        {notes.length > 0 && (
          <small className="order-notes">{notes.join(', ')}</small>
        )}
      </td>
      <td className={order.side === 'buy' ? 'pnl-up' : 'pnl-down'}>
        {t(`components.ordersPanel.${order.side}`)}
      </td>
      <td>{formatQty(order.qty)}</td>
      <td>{formatPrice(order.price)}</td>
      <td>{formatTime(order.createdAt)}</td>
      <td>
        <button
          type="button"
          className="panel-action"
          onClick={() => cancelOrder(order.id)}
        >
          {t('components.ordersPanel.cancel')}
        </button>
      </td>
    </tr>
  )
}

function FillRow({ fill }: { fill: Fill }) {
  const { t } = useLocale()
  const { config, formatPrice, formatQty, formatTime } = useSymbol(fill.symbol)
  const { formatMoney, formatSignedMoney } = useMoneyFormat()

  return (
    <tr>
      <td>{formatTime(fill.time)}</td>
      <td>{config.label}</td>
      <td>{t(`components.ordersPanel.${fill.market}`)}</td>
      <td className={fill.side === 'buy' ? 'pnl-up' : 'pnl-down'}>
        {t(`components.ordersPanel.${fill.side}`)}
      </td>
      <td>{formatQty(fill.qty)}</td>
      <td>{formatPrice(fill.price)}</td>
      {fill.isLiquidation ? (
        <td className="pnl-down">{t('components.ordersPanel.liquidation')}</td>
      ) : (
        <td>
          {t(
            `components.ordersPanel.${fill.isStop ? 'types.stop' : fill.liquidity}`
          )}
        </td>
      )}
      <td>
        {formatMoney(fill.fee)} {config.quote}
      </td>
      <td className={getPnlClass(fill.realizedPnl)}>
        {formatSignedMoney(fill.realizedPnl)} {config.quote}
      </td>
    </tr>
  )
}

function StrategyRow({ run }: { run: LiveStrategy }) {
  const { t } = useLocale()
  const { config, formatPercent, formatQty } = useSymbol(run.symbol)
  const { formatMoney } = useMoneyFormat()
  const { equity, isFailed, label, profit, returnRate } = useLiveStrategy(run)
  const { remove, stop } = useLiveActions()
  const status = run.stopped ? 'stopped' : isFailed ? 'retrying' : 'running'

  return (
    <tr>
      <td>{label}</td>
      <td>
        {config.label} {run.timeframe}
      </td>
      <td>{t(`components.live.statuses.${status}`)}</td>
      <td>
        {formatQty(run.portfolio.qty)} {config.base}
      </td>
      <td>
        {formatMoney(equity)} {config.quote}
      </td>
      <td className={getPnlClass(profit)}>
        {formatPercent(returnRate * 100)}%
      </td>
      <td>{run.tradeCount}</td>
      <td>
        <button
          type="button"
          className="panel-action"
          onClick={() => (run.stopped ? remove(run.id) : stop(run.id))}
        >
          {t(`components.live.${run.stopped ? 'remove' : 'stop'}`)}
        </button>
      </td>
    </tr>
  )
}

export default function OrdersPanel() {
  const { t } = useLocale()
  const [tab, setTab] = useState<PanelTab>('positions')
  const positions = usePositions()
  const spotHoldings = useSpotHoldings()
  const orders = useOpenOrders()
  const fills = useFills()
  const strategies = useLiveStrategies()
  const { getClosingRequest, placeOrder } = useTradingActions()
  // Waits for the user to confirm it.
  const [closing, setClosing] = useState<OrderRequest | null>(null)

  const confirmClosing = (request: OrderRequest) => {
    // When it's refused, the window stays open and says why.
    if (placeOrder(request).ok) setClosing(null)
  }

  const counts: Record<PanelTab, number> = {
    positions: positions.length,
    spot: spotHoldings.length,
    orders: orders.length,
    fills: fills.length,
    strategies: strategies.length
  }
  const tabs: PanelTab[] = [
    'positions',
    'spot',
    'orders',
    'fills',
    'strategies'
  ]
  const label = (key: string) => t(`components.ordersPanel.${key}`)

  return (
    <section className="trade-panel orders-panel">
      <div className="orders-tabs" role="tablist">
        {tabs.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={option === tab}
            className={`orders-tab${option === tab ? ' active' : ''}`}
            onClick={() => setTab(option)}
          >
            {label(option)} ({counts[option]})
          </button>
        ))}
      </div>
      <div className="orders-content" role="tabpanel">
        {counts[tab] === 0 ? (
          <p className="trade-empty">{label(`${tab}Empty`)}</p>
        ) : (
          <table className="orders-table">
            {tab === 'positions' && (
              <>
                <thead>
                  <tr>
                    <th>{label('symbol')}</th>
                    <th>{label('side')}</th>
                    <th>{label('size')}</th>
                    <th>{label('entry')}</th>
                    <th>{label('mark')}</th>
                    <th>{label('liquidationPrice')}</th>
                    <th>{label('unrealizedPnl')}</th>
                    <th aria-label={label('close')} />
                  </tr>
                </thead>
                <tbody>
                  {positions.map((position) => (
                    <PositionRow
                      key={position.symbol}
                      position={position}
                      onClose={(symbol) =>
                        setClosing(getClosingRequest(symbol, 'margin'))
                      }
                    />
                  ))}
                </tbody>
              </>
            )}
            {tab === 'spot' && (
              <>
                <thead>
                  <tr>
                    <th>{label('symbol')}</th>
                    <th>{label('balance')}</th>
                    <th>{label('available')}</th>
                    <th>{label('avgCost')}</th>
                    <th>{label('mark')}</th>
                    <th>{label('value')}</th>
                    <th>{label('unrealizedPnl')}</th>
                    <th aria-label={label('sellAll')} />
                  </tr>
                </thead>
                <tbody>
                  {spotHoldings.map((holding) => (
                    <SpotRow
                      key={holding.symbol}
                      holding={holding}
                      onSell={(symbol) =>
                        setClosing(getClosingRequest(symbol, 'spot'))
                      }
                    />
                  ))}
                </tbody>
              </>
            )}
            {tab === 'orders' && (
              <>
                <thead>
                  <tr>
                    <th>{label('symbol')}</th>
                    <th>{label('market')}</th>
                    <th>{label('type')}</th>
                    <th>{label('side')}</th>
                    <th>{label('size')}</th>
                    <th>{label('price')}</th>
                    <th>{label('time')}</th>
                    <th aria-label={label('cancel')} />
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <OrderRow key={order.id} order={order} />
                  ))}
                </tbody>
              </>
            )}
            {tab === 'fills' && (
              <>
                <thead>
                  <tr>
                    <th>{label('time')}</th>
                    <th>{label('symbol')}</th>
                    <th>{label('market')}</th>
                    <th>{label('side')}</th>
                    <th>{label('size')}</th>
                    <th>{label('price')}</th>
                    <th>{label('liquidity')}</th>
                    <th>{label('fee')}</th>
                    <th>{label('realizedPnl')}</th>
                  </tr>
                </thead>
                <tbody>
                  {fills.map((fill) => (
                    <FillRow key={fill.id} fill={fill} />
                  ))}
                </tbody>
              </>
            )}
            {tab === 'strategies' && (
              <>
                <thead>
                  <tr>
                    <th>{t('components.live.strategy')}</th>
                    <th>{label('symbol')}</th>
                    <th>{t('components.live.status')}</th>
                    <th>{t('components.live.holding')}</th>
                    <th>{t('components.live.value')}</th>
                    <th>{t('components.live.return')}</th>
                    <th>{t('components.live.tradeCount')}</th>
                    <th aria-label={t('components.live.stop')} />
                  </tr>
                </thead>
                <tbody>
                  {strategies.map((run) => (
                    <StrategyRow key={run.id} run={run} />
                  ))}
                </tbody>
              </>
            )}
          </table>
        )}
      </div>
      {closing && (
        <OrderConfirmDialog
          request={closing}
          title={
            closing.market === 'spot'
              ? label('sellAll')
              : t('components.orderConfirm.closePosition')
          }
          onConfirm={() => confirmClosing(closing)}
          onCancel={() => setClosing(null)}
        />
      )}
    </section>
  )
}
