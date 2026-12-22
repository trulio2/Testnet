import { type ITranslations } from '@/types'

export const en: ITranslations = {
  pages: {
    home: {},
    wallet: {
      title: 'Wallet',
      description:
        'Simulated funds for testing. USD backs BTC/USD, the stocks and gold, and BRL backs USD/BRL. USD bought or sold on USD/BRL spot uses this same USD balance.',
      reset: 'Reset account',
      resetConfirm:
        'Reset the account? Balances return to their starting amounts, and positions, spot holdings, open orders, fills, funds history, performance and live strategies are cleared.'
    },
    backtest: {
      title: 'Backtest',
      description:
        'Test a strategy on past prices, and see how it would have done.'
    },
    performance: {
      title: 'Performance',
      description: 'How your trading has done since {time} UTC.',
      partial:
        'How your trading has done since {time} UTC. Older fills are no longer kept.'
    },
    changelog: {}
  },
  nav: {
    home: 'Home',
    backtest: 'Backtest',
    performance: 'Performance',
    wallet: 'Wallet',
    changelog: 'Changelog'
  },
  components: {
    backtest: {
      strategy: 'Strategy',
      saved: 'Saved strategies',
      name: 'Name',
      new: 'New',
      chooseTemplate: 'Start from',
      duplicate: 'Duplicate',
      copyName: '{name} (copy)',
      delete: 'Delete',
      deleteConfirm: 'Delete the strategy "{name}"?',
      templates: {
        weeklyPivots: 'Buy weekly dips, sell strength',
        averageCross: 'Moving average cross',
        targetAndStop: 'Dip with target and stop',
        trendDips: 'Dips in an uptrend',
        scaleIn: 'Buy more as it falls',
        breakout: 'Monthly breakout',
        blank: 'Blank strategy'
      },
      templateNotes: {
        weeklyPivots:
          'Buys below the 120-day average and the weekly S3. Sells part of it above the weekly R1.',
        averageCross:
          'Buys when the price crosses above its 50-day average, and sells when it crosses back.',
        targetAndStop:
          'Buys a drop below the 20-day average. Sells 10% above the buy price, or 5% below it.',
        trendDips:
          'Buys above the 200-day average when the price is also below the 20-day one or the weekly S1. Sells if the uptrend ends.',
        scaleIn:
          'Buys below the weekly S1, more below S2 and the most below S3. Sells above R1 and R2.',
        breakout:
          'Buys when the price crosses above the monthly R1, and sells when it falls back below the monthly pivot.',
        blank: 'One buy rule to change as you like.'
      },
      sides: { buy: 'Buy', sell: 'Sell' },
      sideTitles: { buy: 'When to buy', sell: 'When to sell' },
      ruleTitles: { buy: 'Buy rule {number}', sell: 'Sell rule {number}' },
      addRule: { buy: 'Add buy rule', sell: 'Add sell rule' },
      removeRule: 'Remove {title}',
      or: 'or',
      addCondition: 'Add condition',
      removeCondition: 'Remove condition',
      needs: { required: 'Required', optional: 'Optional' },
      comparisons: {
        below: 'is below',
        above: 'is above',
        crossesBelow: 'crosses below',
        crossesAbove: 'crosses above'
      },
      subjects: {
        price: 'Price',
        rsi: 'RSI',
        macd: 'MACD',
        ichimokuCross: 'Ichimoku conversion line'
      },
      bollingerBands: {
        lower: 'lower band',
        basis: 'middle band',
        upper: 'upper band'
      },
      ichimokuLines: {
        cloudTop: 'top of the cloud',
        cloudBottom: 'bottom of the cloud',
        conversion: 'conversion line',
        base: 'base line',
        leadingA: 'leading span A',
        leadingB: 'leading span B',
        lagging: 'price at the lagging span'
      },
      macdLines: { signal: 'signal line', zero: 'zero' },
      baseLine: 'base line',
      targets: {
        movingAverage: 'moving average',
        bollinger: 'Bollinger band',
        ichimoku: 'Ichimoku',
        pivot: 'pivot level',
        price: 'fixed price',
        averageCost: 'my average buy price'
      },
      descriptions: {
        movingAverage: '{method} {length} ({timeframe})',
        pivot: '{type} {level} ({period})',
        averageCost: 'average buy price {percent}%',
        optional: 'at least {count} of ({conditions})',
        bollinger: 'Bollinger {band} {length}, {multiplier} ({timeframe})',
        ichimoku: 'Ichimoku {line} {periods} ({timeframe})',
        ichimokuCross:
          'Ichimoku conversion {conversion} and base {base} ({timeframe})',
        conversionLine: 'Ichimoku conversion line {periods} ({timeframe})',
        baseLine: 'base line {periods}',
        rsi: 'RSI {length} ({timeframe})',
        macd: 'MACD {periods} ({timeframe})'
      },
      atLeast: 'At least',
      ofOptional: 'of the optional conditions ({count}) must be true',
      sizes: {
        percentOfCapital: '% of starting money',
        percentOfCash: '% of money left',
        amount: '{quote}',
        percentOfHolding: '% of what I hold',
        quantity: '{base}'
      },
      repeats: {
        once: 'once, until the conditions reset',
        every: 'again while true, every'
      },
      candles: 'candles',
      fields: {
        need: 'Required or optional',
        comparison: 'Comparison',
        target: 'Compare with',
        price: 'Price',
        percent: 'Percent above or below',
        method: 'Average type',
        length: 'Average length',
        averageTimeframe: 'Candle size',
        subject: 'What to check',
        rsiLength: 'RSI length',
        rsiLevel: 'RSI level',
        deviations: 'deviations',
        band: 'Band',
        line: 'Line',
        fast: 'fast',
        slow: 'slow',
        signal: 'signal',
        conversion: 'conversion',
        base: 'base',
        leadingB: 'span B',
        displacement: 'displacement',
        periods: 'length',
        pivotPeriod: 'Pivot period',
        pivotType: 'Pivot type',
        level: 'Pivot level',
        minOptional: 'Optional conditions needed',
        size: 'Size',
        sizeUnit: 'Size type',
        repeat: 'How often',
        candles: 'Candles between repeats'
      },
      timingNote:
        'Rules are checked when a candle closes and fill at the open of the next one. If buy and sell rules are true together, only the sell happens.',
      settings: 'Money and costs',
      startingBalance: 'Starting money ({currency})',
      maxInvested: 'Most invested ({currency})',
      noLimit: 'No limit',
      slippage: 'Slippage (%)',
      feeNote:
        'Each fill pays your {symbol} taker fee of {fee}%, which you can change on the Wallet page. Your trading account is not affected.',
      run: 'Run backtest',
      cancel: 'Cancel',
      running: 'Loading prices and testing…',
      fixProblems: 'Fix the problems marked in the strategy first.',
      problems: {
        noBuyRule: 'Add at least one buy rule.',
        noConditions: 'Add at least one condition.',
        tooManyOptional: 'This needs more optional conditions than there are.',
        invalidNumber: 'One of these numbers is not valid.',
        timeframeTooSmall:
          'The indicator needs candles at least as large as the ones being tested.',
        unknownLevel: 'This pivot type does not have this level.',
        fastNotShorter: 'The fast length must be smaller than the slow one.'
      },
      results: 'Backtest results',
      empty: 'Run the backtest to see how the strategy would have done.',
      outdated:
        'You have changed something since this run. Run it again to update the results.',
      noTrades: 'No rule could act in this period, so nothing was traded.',
      readyLate:
        '"{condition}" had no value until {date}, because there are not enough earlier prices.',
      neverReady:
        '"{condition}" never had a value, because there are not enough earlier prices.',
      stats: {
        return: 'Return',
        versusHold: 'Buy and hold: {value}',
        finalValue: 'Final value',
        drawdown: 'Largest drop',
        winRate: 'Winning sells',
        winRateNote: 'Sells that made a profit',
        trades: 'Trades',
        tradeCounts: '{buys} buys, {sells} sells',
        profitFactor: 'Profit factor',
        profitFactorNote: 'Money won for each 1 lost',
        fees: 'Fees paid',
        timeInvested: 'Time invested',
        realized: 'Profit from sells',
        stillHeld: 'Still held at the end',
        stillHeldNote: 'Bought at {price} on average: {result}'
      },
      charts: {
        price: 'Price and trades',
        value: 'Account value',
        strategy: 'Strategy',
        hold: 'Buy and hold',
        start: 'Start',
        lines: 'Indicators used by the strategy',
        toggleLine: 'Show or hide',
        fixedPrice: 'Fixed price'
      },
      share: {
        button: 'Copy link',
        copied:
          'Link copied. Whoever opens it gets a copy of this strategy, not your results.',
        copyYourself: 'Your browser did not allow copying. Copy the link here:',
        fixFirst: 'Fix the problems in this strategy to share it',
        link: 'Link to this strategy',
        title: 'Shared strategy',
        received: '"{name}", set up for {symbol} on {timeframe} candles:',
        invalid:
          'This link does not contain a strategy that can be read. It may have been cut off.',
        add: 'Add to my strategies',
        dismiss: 'Dismiss'
      },
      comparison: {
        title: 'Compare runs',
        runAll: 'Run all my strategies ({count})',
        needsTwo:
          'Save at least two strategies to run them all on the same prices.',
        leftOut: 'Left out until their problems are fixed: {names}.',
        empty: 'Every backtest you run is listed here, to compare them.',
        clear: 'Clear',
        strategy: 'Strategy',
        settings:
          'Starting money: {money}. Fee: {fee}%. Slippage: {slippage}%. Fees paid: {paid}.',
        maxInvested: 'Most invested: {money}.',
        return: 'Return',
        versusHold: 'Against holding',
        drawdown: 'Largest drop',
        winRate: 'Winning sells',
        trades: 'Trades',
        actions: 'Actions',
        open: 'Open',
        openNote: 'Go back to this strategy and these prices',
        remove: 'Remove {name}',
        note: 'Only runs on the same symbol and period can be compared directly. "Against holding" is the return minus what buying and holding would have made.'
      },
      trades: {
        title: 'Trades ({count})',
        time: 'Time (UTC)',
        rule: 'Rule',
        price: 'Price',
        quantity: 'Quantity',
        total: 'Total',
        result: 'Result',
        why: 'What was true',
        show: 'Show on the chart',
        more: 'Show more ({count} left)',
        note: 'Results include the fees of both the buys and the sell. Select a time to see that trade on the chart.'
      }
    },
    history: {
      title: 'Price data',
      result: 'Loaded prices',
      symbol: 'Symbol',
      timeframe: 'Candle size',
      from: 'From',
      to: 'To',
      period: 'Last years',
      years: '{count}Y',
      source: 'Source',
      sources: { binance: 'Binance', twelveData: 'Twelve Data' },
      sourceNotes: {
        binance:
          'The same contract you trade here. It trades every day, and only since it was listed in the last year or so.',
        twelveData:
          'The real market, with much older prices. Stocks trade on weekdays only, in US market hours, and are adjusted for splits.'
      },
      key: 'Twelve Data API key',
      saveKey: 'Save',
      keyNote:
        'Kept in this browser and sent only to Twelve Data. Use your own key: the free plan is for personal use.',
      getKey: 'Get a free key',
      keySaved: 'API key saved in this browser.',
      removeKey: 'Remove',
      load: 'Preview prices',
      cancel: 'Cancel',
      empty: 'Choose a symbol and period, then preview its prices.',
      loading: 'Loading prices…',
      waiting:
        'Twelve Data limits requests per minute. This continues by itself in under a minute.',
      loaded: '{count} candles from {source}, {from} to {to}',
      startsLate: 'There are no earlier prices: these start on {date}.',
      errors: {
        invalidRange:
          'Choose a start date before the end date, and not in the future.',
        missingKey: 'Add your Twelve Data API key first.',
        invalidKey: 'Twelve Data did not accept this API key.',
        planLimit: 'Your Twelve Data plan does not include this symbol.',
        dailyLimit:
          'You have used all of your Twelve Data requests for today. They reset at midnight UTC.',
        tooMany:
          'That is more than 100,000 candles. Choose a shorter period or a larger candle size.',
        noData: 'There are no prices for this period.',
        unavailable:
          'Could not load prices. Check your connection and try again.'
      }
    },
    ticker: {
      symbols: 'Symbols',
      change: '24h change',
      high: '24h high',
      low: '24h low',
      volume: '24h volume'
    },
    connection: {
      connecting: 'Connecting…',
      live: 'Live',
      reconnecting: 'Reconnecting…'
    },
    chart: {
      timeframe: 'Timeframe',
      loading: 'Loading chart',
      feedNote: {
        spot: 'Prices from {feed} on Binance',
        futures: 'Prices from the {feed} perpetual on Binance Futures'
      },
      buy: 'Buy',
      sell: 'Sell',
      entry: 'Entry',
      liquidation: 'Liq.',
      spot: 'Spot'
    },
    orderForm: {
      title: 'Order',
      type: 'Order type',
      market: 'Market',
      limit: 'Limit',
      stop: 'Stop',
      size: 'Size ({unit})',
      price: 'Price ({unit})',
      triggerPrice: 'Trigger price ({unit})',
      marketNote: 'Fills now at the best available price.',
      stopNote:
        'Waits for this price, then fills at market. To sell, set it below the current price. To buy, above.',
      reduceOnly: 'Reduce only: never opens a position',
      stopLoss: 'Stop loss',
      takeProfit: 'Take profit',
      optional: 'Optional',
      paused:
        'Paused until the time you were away can be checked. This is retried every 30 seconds.',
      mode: 'Mode',
      spot: 'Spot',
      canSpend: 'Can spend ({asset})',
      spotBalance: '{asset} balance',
      canSell: 'Can sell ({asset})',
      buySpot: 'Buy',
      sellSpot: 'Sell',
      orderValue: 'Order value',
      margin: 'Margin',
      buyingPower: 'Buying power',
      fees: 'Maker / taker fee',
      leverageRejected:
        'Not enough available {quote} for {leverage}x. Add funds or reduce your position.',
      buy: 'Buy / Long',
      sell: 'Sell / Short',
      errors: {
        invalidQty: 'Enter a valid size.',
        invalidPrice: 'Enter a valid price.',
        belowMinNotional: 'Order value must be at least {min} {quote}.',
        insufficientMargin:
          'Not enough available {quote}. Add funds in your wallet or raise your leverage.',
        insufficientFunds:
          'Not enough available {quote}. Add funds in your wallet.',
        insufficientSpotBalance: 'You can only sell up to {available} {base}.',
        marketUnavailable: 'Market data is unavailable right now.',
        stopWrongSide:
          'A stop to sell has to be below the current price, and a stop to buy above it.',
        nothingToReduce: 'There is no position for this order to reduce.',
        exitsNotOpening:
          "This order only closes your position, so it can't have a stop loss or take profit.",
        invalidStopLoss:
          'The stop loss has to be below the entry price for a buy, and above it for a sell.',
        invalidTakeProfit:
          'The take profit has to be above the entry price for a buy, and below it for a sell.'
      }
    },
    orderConfirm: {
      title: 'Confirm order',
      closePosition: 'Close position',
      limitPrice: 'Limit price',
      triggerPrice: 'Trigger price',
      estimatedPrice: 'Estimated fill price',
      estimatedFee: 'Estimated fee',
      liquidationPrice: 'Estimated liq. price',
      yes: 'Yes',
      confirmBuy: 'Confirm buy',
      confirmSell: 'Confirm sell',
      cancel: 'Cancel'
    },
    notifications: {
      title: 'Order notifications',
      dismiss: 'Dismiss',
      placed: {
        limit: 'Limit order placed',
        stop: 'Stop order placed',
        buy: 'Buy {qty} {base} at {price} {quote}',
        sell: 'Sell {qty} {base} at {price} {quote}'
      },
      filled: {
        order: 'Order filled',
        stop: 'Stop order filled',
        buy: 'Bought {qty} {base} at {price} {quote}',
        sell: 'Sold {qty} {base} at {price} {quote}'
      }
    },
    account: {
      title: 'Account',
      wallet: 'Wallet balance',
      unrealizedPnl: 'Unrealized PnL',
      equity: 'Equity',
      usedMargin: 'Used margin',
      available: 'Available',
      addFunds: 'Add funds'
    },
    walletBalance: {
      usedFor: 'Used for {symbols}',
      usedForMany: 'Used for {symbol} and {count} more'
    },
    indicators: {
      title: 'Indicators',
      show: 'Show',
      hide: 'Hide',
      showAll: 'Show all',
      hideAll: 'Hide all',
      showList: 'Show list ({count})',
      hideList: 'Hide list',
      settings: 'Settings',
      remove: 'Remove',
      defaults: 'Defaults',
      cancel: 'Cancel',
      ok: 'Ok',
      names: {
        movingAverage: 'Moving Average',
        bollinger: 'Bollinger Bands',
        ichimoku: 'Ichimoku Cloud',
        pivots: 'Pivots',
        rsi: 'Relative Strength Index (RSI)',
        macd: 'MACD'
      },
      shortNames: {
        movingAverage: 'MA',
        bollinger: 'BB',
        ichimoku: 'Ichimoku Cloud',
        pivots: 'Pivots',
        rsi: 'RSI',
        macd: 'MACD'
      },
      tabs: { inputs: 'Inputs', style: 'Style' },
      methods: { sma: 'Simple', ema: 'Exponential', wma: 'Weighted' },
      sources: {
        close: 'close',
        open: 'open',
        high: 'high',
        low: 'low',
        hl2: 'hl2',
        hlc3: 'hlc3',
        ohlc4: 'ohlc4'
      },
      pivotTypes: {
        traditional: 'Traditional',
        fibonacci: 'Fibonacci',
        woodie: 'Woodie',
        classic: 'Classic',
        dm: 'DM',
        camarilla: 'Camarilla'
      },
      pivotTimeframes: {
        auto: 'Auto',
        day: 'Daily',
        week: 'Weekly',
        month: 'Monthly',
        year: 'Yearly'
      },
      positions: { left: 'Left', right: 'Right' },
      fields: {
        method: 'Type',
        length: 'Length',
        source: 'Source',
        offset: 'Offset',
        color: 'Color',
        lineWidth: 'Line width',
        conversionPeriods: 'Conversion Line Periods',
        basePeriods: 'Base Line Periods',
        laggingPeriods: 'Lagging Span 2 Periods',
        displacement: 'Displacement',
        conversionLine: 'Conversion Line',
        baseLine: 'Base Line',
        laggingSpan: 'Lagging Span',
        leadingSpanA: 'Leading Span A',
        leadingSpanB: 'Leading Span B',
        cloudUp: 'Cloud, span A above',
        cloudDown: 'Cloud, span B above',
        multiplier: 'Standard Deviations',
        basis: 'Basis',
        upperBand: 'Upper Band',
        lowerBand: 'Lower Band',
        background: 'Background',
        upperLevel: 'Upper Level',
        lowerLevel: 'Lower Level',
        fastLength: 'Fast Length',
        slowLength: 'Slow Length',
        signalLength: 'Signal Length',
        macdLine: 'MACD Line',
        signalLine: 'Signal Line',
        histogramUp: 'Histogram, above zero',
        histogramDown: 'Histogram, below zero',
        type: 'Type',
        pivotsTimeframe: 'Pivots Timeframe',
        pivotsBack: 'Number of Pivots Back',
        labels: 'Labels',
        showLabels: 'Show Labels',
        showPrices: 'Show Prices',
        labelsPosition: 'Labels Position',
        levels: 'Levels'
      }
    },
    feeSettings: {
      title: 'Trading fees',
      note: 'Match the fees of another platform. Taker applies to market orders, limit orders that cross the book and liquidations; maker applies to limit orders that rest first. A negative maker fee is a rebate. Changes apply to future fills, and resetting the account keeps them.',
      maker: 'Maker fee (%)',
      taker: 'Taker fee (%)',
      save: 'Save',
      defaults: 'Defaults',
      saved: '{symbol} fees saved.',
      restored: '{symbol} fees restored to the defaults.',
      invalid:
        'Maker fee must be between {minMaker}% and {max}%, and taker fee between 0% and {max}%.'
    },
    depositForm: {
      title: 'Add funds',
      currency: 'Currency',
      amount: 'Amount ({currency})',
      submit: 'Add funds',
      added: 'Added {amount} {currency}.',
      invalidAmount: 'Enter an amount between {min} and {max}.'
    },
    fundsHistory: {
      title: 'Funds history',
      filter: 'Filter by currency',
      all: 'All',
      time: 'Time (UTC)',
      type: 'Type',
      market: 'Market',
      currency: 'Currency',
      amount: 'Amount',
      balance: 'Balance',
      initial: 'Starting balance',
      deposit: 'Deposit',
      trade: 'Trade',
      liquidation: 'Liquidation',
      lossCovered: 'Loss covered',
      spotBuy: 'Spot buy',
      spotSell: 'Spot sell',
      empty: 'No entries yet.'
    },
    liquidation: {
      message:
        'Your {side} {symbol} position of {qty} was liquidated at {price} {quote}. Your open {quote} orders were cancelled.',
      dismiss: 'Dismiss'
    },
    simulation: {
      title: 'While you were away',
      running: 'Checking what the market did…',
      checkedUpTo: 'Checked up to {time} UTC',
      failed:
        'Could not load market data. Trading stays paused and this will try again shortly.',
      retry: 'Retry',
      blocked:
        'You can keep trading {available}. Open orders and positions on {waiting} wait, and are checked once their data can be loaded.',
      continueWithout: 'Continue without them',
      notChecked: 'Not checked yet: {waiting}.',
      nothingHappened: 'No orders filled and nothing was liquidated.',
      fill: '{market} {side} of {qty} {base} on {symbol} filled at {price} {quote}.',
      stopFill:
        'Stop reached: {market} {side} of {qty} {base} on {symbol} filled at {price} {quote}.',
      cancelled: 'Open orders cancelled: {count}.',
      estimated:
        'Timing estimated: detailed market data is no longer available.',
      close: 'Close'
    },
    session: {
      title: 'Testnet is open in another tab',
      description:
        'Your account runs in one tab at a time. This tab takes over when the other one closes.'
    },
    spotBalance: {
      title: 'Spot {asset}',
      boughtOn: 'Bought on {symbol}',
      available: 'Available to sell',
      avgCost: 'Average cost',
      value: 'Value',
      unrealizedPnl: 'Unrealized PnL'
    },
    live: {
      title: 'Live strategies',
      start: 'Trade live',
      startNote:
        'Trades {symbol} spot with {money} of your account, checking the rules each time a {timeframe} candle closes. Always uses Binance prices.',
      startButton: 'Start trading live',
      started: 'Started. Later changes to the strategy do not affect it.',
      startFailures: {
        invalidStrategy: 'Fix the problems marked in the strategy first.',
        symbolBusy:
          'A strategy is already trading {symbol}. Stop it before starting another one.',
        insufficientFunds:
          'Your account does not have {money} free. Add funds, or lower the starting money.',
        marketUnavailable:
          'Market data is not ready yet. Try again in a moment.'
      },
      strategy: 'Strategy',
      status: 'Status',
      statuses: {
        running: 'Running',
        retrying: 'No prices, retrying',
        stopped: 'Stopped'
      },
      nextCheck: 'Next check at {time} UTC',
      failed: 'Could not load prices. Trying again every 30 seconds.',
      stoppedAt: 'Stopped at {time} UTC',
      stop: 'Stop',
      stopAndSell: 'Stop and sell',
      sellFailed:
        'The sale was refused, so it is still running. You can stop it without selling.',
      remove: 'Remove',
      value: 'Value',
      return: 'Return',
      holding: 'Holding',
      holdingAt: '{qty} {base} at {price}',
      cash: 'Money left',
      missing:
        'Not enough past prices yet for {targets}. Conditions that use it count as false.',
      issues: {
        noFunds:
          'Could not {side} at {time} UTC: not enough {quote} free in your account.',
        noCoins:
          'Could not {side} at {time} UTC: its {base} is set aside for your open orders.',
        refused: 'Could not {side} at {time} UTC: the order was refused.',
        soldByHand:
          'Some of its {base} was sold outside the strategy. Noticed at {time} UTC, and counted as sold at that price.'
      },
      rules: 'Rules',
      trades: 'Trades ({count})',
      tradeCount: 'Trades',
      noTrades: 'Nothing traded yet.',
      missed: 'Filled at its past price, because the page was closed.',
      soldOnStop: 'Sold when stopped',
      note: 'The page has to be open to trade at live prices. What was missed while it was closed is worked out when you come back, at the prices of that time.'
    },
    performance: {
      summary: 'Summary',
      profit: 'Profit',
      profitNote: '{open} of it is still open',
      return: 'Return',
      returnNote: 'On the {amount} you put in',
      value: 'Account value',
      valueNote: 'Balance and everything open',
      drawdown: 'Largest drop',
      drawdownNote: 'From its highest value',
      winRate: 'Win rate',
      winRateNote: '{wins} of {count} closed trades',
      profitFactor: 'Profit factor',
      profitFactorNote: 'Won for each 1 lost',
      averageWin: 'Average win',
      averageLoss: 'Average loss',
      best: 'Best: {amount}',
      worst: 'Worst: {amount}',
      chart: 'Account value over time',
      putIn: 'Put in',
      failed: 'Could not load past prices. Trying again every minute.',
      loading: 'Loading past prices',
      bySymbol: 'By symbol',
      bySymbolNote: 'Results are after fees.',
      symbol: 'Symbol',
      closed: 'Closed trades',
      closedResult: 'Closed',
      openResult: 'Still open',
      fees: 'Fees',
      total: 'Total',
      lossCovered: 'Losses beyond the balance, covered',
      noTrades: 'Nothing traded in this currency yet.',
      trades: 'Closed trades',
      tradesNote:
        'Each time a position or holding was closed, or part of it. After fees.',
      noClosed: 'No closed trades yet.',
      position: 'Position',
      quantity: 'Quantity',
      closePrice: 'Closed at',
      result: 'Result',
      showMore: 'Show more ({count} left)'
    },
    ordersPanel: {
      strategies: 'Strategies',
      strategiesEmpty: 'No live strategies. Start one from the Backtest page.',
      spot: 'Spot',
      spotEmpty: 'No spot holdings.',
      margin: 'Margin',
      market: 'Market',
      type: 'Type',
      types: {
        limit: 'Limit',
        stop: 'Stop',
        stopLoss: 'Stop loss',
        takeProfit: 'Take profit'
      },
      reduceOnly: 'Reduce only',
      balance: 'Balance',
      available: 'Available',
      avgCost: 'Avg. cost',
      value: 'Value',
      sellAll: 'Sell all',
      positions: 'Positions',
      orders: 'Open orders',
      fills: 'Fills',
      positionsEmpty: 'No open positions.',
      ordersEmpty: 'No open orders.',
      fillsEmpty: 'No fills yet.',
      symbol: 'Symbol',
      side: 'Side',
      size: 'Size',
      entry: 'Entry',
      mark: 'Mark',
      liquidationPrice: 'Liq. price',
      price: 'Price',
      time: 'Time (UTC)',
      liquidity: 'Liquidity',
      fee: 'Fee',
      unrealizedPnl: 'Unrealized PnL',
      realizedPnl: 'Realized PnL',
      long: 'Long',
      short: 'Short',
      buy: 'Buy',
      sell: 'Sell',
      maker: 'Maker',
      taker: 'Taker',
      liquidation: 'Liquidation',
      close: 'Close',
      cancel: 'Cancel'
    },
    orderBook: {
      title: 'Order book',
      price: 'Price',
      size: 'Size',
      total: 'Total',
      spread: 'Spread',
      widenSpread: 'Increase spread',
      narrowSpread: 'Decrease spread'
    },
    recentTrades: {
      title: 'Recent trades',
      price: 'Price',
      size: 'Size',
      time: 'Time (UTC)'
    }
  },
  error: {
    connectionError: 'Connection Error',
    retry: 'Retry',
    goToLogin: 'Go to Login'
  }
}
