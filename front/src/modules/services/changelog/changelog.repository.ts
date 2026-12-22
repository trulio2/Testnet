import type { ChangelogEntry, IChangelogRepository } from '@/types'

export default class ChangelogRepository implements IChangelogRepository {
  public getEntries(): ChangelogEntry[] {
    return [
      {
        version: '0.15.0',
        items: [
          {
            type: 'added',
            text: 'New chart indicators: Bollinger Bands on the candles, and RSI and MACD below them. Each has its own settings and can be added more than once.'
          },
          {
            type: 'added',
            text: 'Backtest rules and live strategies can use the RSI, the MACD, Bollinger Bands and every line of the Ichimoku Cloud, on any candle size.'
          },
          {
            type: 'added',
            text: 'Backtest results show the RSI and MACD of your rules below the price.'
          }
        ]
      },
      {
        version: '0.14.0',
        items: [
          {
            type: 'added',
            text: 'Orders are confirmed first, also when closing a position or selling a whole spot holding, in a window with the price, value, fee and liquidation price to expect.'
          },
          {
            type: 'added',
            text: 'A notification in the bottom right corner when an order is placed and when one fills, on every page.'
          }
        ]
      },
      {
        version: '0.13.0',
        items: [
          {
            type: 'added',
            text: 'Performance page: your profit, return, win rate and largest drop, with the results of each symbol and closed trade after fees.'
          },
          {
            type: 'added',
            text: 'See what your account was worth over time, including while the page was closed.'
          }
        ]
      },
      {
        version: '0.12.0',
        items: [
          {
            type: 'added',
            text: 'Trade a strategy live: start any saved strategy from the Backtest page, and it buys and sells spot with its own share of your account whenever its rules are met.'
          },
          {
            type: 'added',
            text: 'When you come back, live strategies work out the candles they missed and fill at the prices of that time.'
          },
          {
            type: 'added',
            text: 'Follow each live strategy on the Backtest page, or in the new Strategies tab under the chart.'
          },
          {
            type: 'changed',
            text: 'The 24h change, high, low and volume moved from the header to below the buy and sell buttons.'
          }
        ]
      },
      {
        version: '0.11.0',
        items: [
          {
            type: 'added',
            text: 'Stop orders: buy or sell at market once the price reaches the level you set, also while you were away.'
          },
          {
            type: 'added',
            text: 'Add a stop loss and take profit to a margin order. They are placed when it fills, and when one of them fills the other is cancelled.'
          },
          {
            type: 'added',
            text: 'Reduce only orders can shrink a position but never open one, and are cancelled when the position closes.'
          }
        ]
      },
      {
        version: '0.10.0',
        items: [
          {
            type: 'added',
            text: 'Compare backtests: every run is listed with its results, one button runs all your saved strategies on the same prices, and any earlier run can be opened again.'
          },
          {
            type: 'added',
            text: 'Share a strategy with a link. Opening it shows the rules and asks before adding them.'
          },
          {
            type: 'added',
            text: 'The backtest price chart shows the averages, pivot levels and prices the strategy uses, and there are three more templates.'
          }
        ]
      },
      {
        version: '0.9.0',
        items: [
          {
            type: 'added',
            text: 'Build and run strategies on the Backtest page. Combine required and optional conditions on moving averages, pivot levels, fixed prices and your average buy price, and choose how much each rule buys or sells.'
          },
          {
            type: 'added',
            text: 'Backtest results with return, largest drop, winning sells and fees, next to simply buying and holding. Strategies are saved in this browser, and there are templates to start from.'
          },
          {
            type: 'added',
            text: 'Backtest charts with every buy and sell on the price, the account value next to buying and holding, and a list of trades with the conditions that caused each one.'
          }
        ]
      },
      {
        version: '0.8.0',
        items: [
          {
            type: 'added',
            text: 'Backtest page, first step: load past prices for any symbol and period. Stocks and gold can also use Twelve Data, with your own API key, for prices from before they were listed on Binance.'
          }
        ]
      },
      {
        version: '0.7.1',
        items: [
          {
            type: 'fixed',
            text: 'When only one market data connection drops, orders and liquidations it missed are now replayed when it comes back, even if the other one kept going.'
          },
          {
            type: 'changed',
            text: 'If one of the two connections cannot be loaded when you come back, you can keep trading on the other one while it waits.'
          }
        ]
      },
      {
        version: '0.7.0',
        items: [
          {
            type: 'added',
            text: 'Stocks and gold: NVDA, TSLA, AAPL, MSFT, GOOGL, SPY, SPCX and XAU against USD, priced from Binance Futures perpetuals and using your USD balance.'
          }
        ]
      },
      {
        version: '0.6.0',
        items: [
          {
            type: 'added',
            text: 'When you come back with open orders or positions, the time you were away is replayed in the order it happened, and a window shows what was filled or liquidated.'
          }
        ]
      },
      {
        version: '0.5.0',
        items: [
          {
            type: 'added',
            text: 'Spot trading: buy and sell BTC outright, held apart from long and short positions, and buy or sell USD for BRL using your USD balance.'
          }
        ]
      },
      {
        version: '0.4.2',
        items: [
          {
            type: 'added',
            text: 'Plus and minus buttons around the order book spread group the book into wider price steps, up to a maximum for each symbol.'
          }
        ]
      },
      {
        version: '0.4.1',
        items: [
          {
            type: 'added',
            text: 'Collapse the indicator list, and hide or show every indicator at once.'
          },
          {
            type: 'fixed',
            text: 'Pivots for the current period now extend to the end of the period instead of stopping at the last candle.'
          }
        ]
      },
      {
        version: '0.4.0',
        items: [
          {
            type: 'added',
            text: 'Chart indicators: moving averages, Ichimoku Cloud and pivots, each with its own settings, and more than one of the same kind at a time.'
          }
        ]
      },
      {
        version: '0.3.1',
        items: [
          {
            type: 'changed',
            text: 'The browser tab shows the current page, or the symbol and live price on a trading page.'
          }
        ]
      },
      {
        version: '0.3.0',
        items: [
          {
            type: 'added',
            text: 'Configurable maker and taker fees per symbol on the wallet page, including negative maker fees as rebates.'
          }
        ]
      },
      {
        version: '0.2.1',
        items: [
          {
            type: 'changed',
            text: 'The chart remembers your selected timeframe after a reload.'
          }
        ]
      },
      {
        version: '0.2.0',
        items: [
          {
            type: 'added',
            text: 'Leverage from 1x to 50x, set per symbol, with margin and buying power shown on the order form.'
          },
          {
            type: 'added',
            text: 'Liquidation: positions close when equity falls to the 0.5% maintenance margin, and balances stop at zero after a price gap.'
          },
          {
            type: 'added',
            text: 'Liquidation price on open positions and on the chart, and a notice when a position is liquidated, including while you were away.'
          }
        ]
      },
      {
        version: '0.1.0',
        items: [
          {
            type: 'added',
            text: 'Live BTC/USD and USD/BRL market screen: chart, order book, recent trades and 24h stats, using Binance data.'
          },
          {
            type: 'added',
            text: 'Simulated trading: market and limit orders, long and short positions, and fees, saved in your browser.'
          },
          {
            type: 'added',
            text: 'Wallet page with separate USD and BRL balances, an option to add funds, and a funds history.'
          },
          {
            type: 'added',
            text: 'Limit orders the price reached while you were away fill when you come back.'
          },
          {
            type: 'added',
            text: 'The account runs in one tab at a time, and another open tab takes over when that one closes.'
          }
        ]
      },
      {
        version: '0.0.1',
        items: []
      }
    ]
  }
}
