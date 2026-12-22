import type {
  BuySize,
  BollingerBand,
  Comparison,
  ConditionSubject,
  IchimokuLine,
  MacdLine,
  PriceTargetType,
  RuleRepeat,
  SellSize,
  StrategyProblemReason,
  StrategyTemplate
} from './backtest.types'
import type { HistoryFailure, HistorySource } from './history.types'
import type { IndicatorType } from './indicator.types'
import type { TradeSide } from './market.types'

export type Locale = 'en' | 'pt'

interface IPages {
  home: {}
  wallet: {
    title: string
    description: string
    reset: string
    resetConfirm: string
  }
  backtest: {
    title: string
    description: string
  }
  performance: {
    title: string
    description: string
    partial: string
  }
  changelog: {}
}

interface INav {
  home: string
  backtest: string
  performance: string
  wallet: string
  changelog: string
}

interface IComponents {
  backtest: {
    strategy: string
    saved: string
    name: string
    new: string
    chooseTemplate: string
    duplicate: string
    copyName: string
    delete: string
    deleteConfirm: string
    templates: Record<StrategyTemplate, string>
    templateNotes: Record<StrategyTemplate, string>
    sides: Record<TradeSide, string>
    sideTitles: Record<TradeSide, string>
    ruleTitles: Record<TradeSide, string>
    addRule: Record<TradeSide, string>
    removeRule: string
    or: string
    addCondition: string
    removeCondition: string
    needs: Record<'required' | 'optional', string>
    comparisons: Record<Comparison, string>
    subjects: Record<ConditionSubject, string>
    targets: Record<PriceTargetType, string>
    bollingerBands: Record<BollingerBand, string>
    ichimokuLines: Record<IchimokuLine, string>
    macdLines: Record<MacdLine, string>
    baseLine: string
    descriptions: Record<
      | 'movingAverage'
      | 'pivot'
      | 'averageCost'
      | 'optional'
      | 'bollinger'
      | 'ichimoku'
      | 'ichimokuCross'
      | 'conversionLine'
      | 'baseLine'
      | 'rsi'
      | 'macd',
      string
    >
    atLeast: string
    ofOptional: string
    sizes: Record<BuySize['type'] | SellSize['type'], string>
    repeats: Record<RuleRepeat['type'], string>
    candles: string
    fields: {
      need: string
      comparison: string
      target: string
      price: string
      percent: string
      method: string
      length: string
      averageTimeframe: string
      subject: string
      rsiLength: string
      rsiLevel: string
      deviations: string
      band: string
      line: string
      fast: string
      slow: string
      signal: string
      conversion: string
      base: string
      leadingB: string
      displacement: string
      periods: string
      pivotPeriod: string
      pivotType: string
      level: string
      minOptional: string
      size: string
      sizeUnit: string
      repeat: string
      candles: string
    }
    timingNote: string
    settings: string
    startingBalance: string
    maxInvested: string
    noLimit: string
    slippage: string
    feeNote: string
    run: string
    cancel: string
    running: string
    fixProblems: string
    problems: Record<StrategyProblemReason, string>
    results: string
    empty: string
    outdated: string
    noTrades: string
    readyLate: string
    neverReady: string
    stats: {
      return: string
      versusHold: string
      finalValue: string
      drawdown: string
      winRate: string
      winRateNote: string
      trades: string
      tradeCounts: string
      profitFactor: string
      profitFactorNote: string
      fees: string
      timeInvested: string
      realized: string
      stillHeld: string
      stillHeldNote: string
    }
    charts: {
      price: string
      value: string
      strategy: string
      hold: string
      start: string
      lines: string
      toggleLine: string
      fixedPrice: string
    }
    share: {
      button: string
      copied: string
      copyYourself: string
      fixFirst: string
      link: string
      title: string
      received: string
      invalid: string
      add: string
      dismiss: string
    }
    comparison: {
      title: string
      runAll: string
      needsTwo: string
      leftOut: string
      empty: string
      clear: string
      strategy: string
      settings: string
      maxInvested: string
      return: string
      versusHold: string
      drawdown: string
      winRate: string
      trades: string
      actions: string
      open: string
      openNote: string
      remove: string
      note: string
    }
    trades: {
      title: string
      time: string
      rule: string
      price: string
      quantity: string
      total: string
      result: string
      why: string
      show: string
      more: string
      note: string
    }
  }
  history: {
    title: string
    result: string
    symbol: string
    timeframe: string
    from: string
    to: string
    period: string
    years: string
    source: string
    sources: Record<HistorySource, string>
    sourceNotes: Record<HistorySource, string>
    key: string
    saveKey: string
    keyNote: string
    getKey: string
    keySaved: string
    removeKey: string
    load: string
    cancel: string
    empty: string
    loading: string
    waiting: string
    loaded: string
    startsLate: string
    errors: Record<HistoryFailure, string>
  }
  ticker: {
    symbols: string
    change: string
    high: string
    low: string
    volume: string
  }
  connection: {
    connecting: string
    live: string
    reconnecting: string
  }
  chart: {
    timeframe: string
    loading: string
    feedNote: {
      spot: string
      futures: string
    }
    buy: string
    sell: string
    entry: string
    liquidation: string
    spot: string
  }
  orderForm: {
    title: string
    type: string
    market: string
    limit: string
    stop: string
    size: string
    price: string
    triggerPrice: string
    marketNote: string
    stopNote: string
    reduceOnly: string
    stopLoss: string
    takeProfit: string
    optional: string
    paused: string
    mode: string
    spot: string
    canSpend: string
    spotBalance: string
    canSell: string
    buySpot: string
    sellSpot: string
    orderValue: string
    margin: string
    buyingPower: string
    fees: string
    leverageRejected: string
    buy: string
    sell: string
    errors: {
      invalidQty: string
      invalidPrice: string
      belowMinNotional: string
      insufficientMargin: string
      insufficientFunds: string
      insufficientSpotBalance: string
      marketUnavailable: string
      stopWrongSide: string
      nothingToReduce: string
      exitsNotOpening: string
      invalidStopLoss: string
      invalidTakeProfit: string
    }
  }
  orderConfirm: {
    title: string
    closePosition: string
    limitPrice: string
    triggerPrice: string
    estimatedPrice: string
    estimatedFee: string
    liquidationPrice: string
    yes: string
    confirmBuy: string
    confirmSell: string
    cancel: string
  }
  notifications: {
    title: string
    dismiss: string
    placed: {
      limit: string
      stop: string
      buy: string
      sell: string
    }
    filled: {
      order: string
      stop: string
      buy: string
      sell: string
    }
  }
  account: {
    title: string
    wallet: string
    unrealizedPnl: string
    equity: string
    usedMargin: string
    available: string
    addFunds: string
  }
  walletBalance: {
    usedFor: string
    usedForMany: string
  }
  indicators: {
    title: string
    show: string
    hide: string
    showAll: string
    hideAll: string
    showList: string
    hideList: string
    settings: string
    remove: string
    defaults: string
    cancel: string
    ok: string
    names: Record<IndicatorType, string>
    shortNames: Record<IndicatorType, string>
    tabs: Record<'inputs' | 'style', string>
    methods: Record<'sma' | 'ema' | 'wma', string>
    sources: Record<
      'close' | 'open' | 'high' | 'low' | 'hl2' | 'hlc3' | 'ohlc4',
      string
    >
    pivotTypes: Record<
      'traditional' | 'fibonacci' | 'woodie' | 'classic' | 'dm' | 'camarilla',
      string
    >
    pivotTimeframes: Record<'auto' | 'day' | 'week' | 'month' | 'year', string>
    positions: Record<'left' | 'right', string>
    fields: {
      method: string
      length: string
      source: string
      offset: string
      color: string
      lineWidth: string
      conversionPeriods: string
      basePeriods: string
      laggingPeriods: string
      displacement: string
      conversionLine: string
      baseLine: string
      laggingSpan: string
      leadingSpanA: string
      leadingSpanB: string
      cloudUp: string
      cloudDown: string
      multiplier: string
      basis: string
      upperBand: string
      lowerBand: string
      background: string
      upperLevel: string
      lowerLevel: string
      fastLength: string
      slowLength: string
      signalLength: string
      macdLine: string
      signalLine: string
      histogramUp: string
      histogramDown: string
      type: string
      pivotsTimeframe: string
      pivotsBack: string
      labels: string
      showLabels: string
      showPrices: string
      labelsPosition: string
      levels: string
    }
  }
  feeSettings: {
    title: string
    note: string
    maker: string
    taker: string
    save: string
    defaults: string
    saved: string
    restored: string
    invalid: string
  }
  depositForm: {
    title: string
    currency: string
    amount: string
    submit: string
    added: string
    invalidAmount: string
  }
  fundsHistory: {
    title: string
    filter: string
    all: string
    time: string
    type: string
    market: string
    currency: string
    amount: string
    balance: string
    initial: string
    deposit: string
    trade: string
    liquidation: string
    lossCovered: string
    spotBuy: string
    spotSell: string
    empty: string
  }
  liquidation: {
    message: string
    dismiss: string
  }
  simulation: {
    title: string
    running: string
    checkedUpTo: string
    failed: string
    retry: string
    blocked: string
    continueWithout: string
    notChecked: string
    nothingHappened: string
    fill: string
    stopFill: string
    cancelled: string
    estimated: string
    close: string
  }
  session: {
    title: string
    description: string
  }
  spotBalance: {
    title: string
    boughtOn: string
    available: string
    avgCost: string
    value: string
    unrealizedPnl: string
  }
  live: {
    title: string
    start: string
    startNote: string
    startButton: string
    started: string
    startFailures: {
      invalidStrategy: string
      symbolBusy: string
      insufficientFunds: string
      marketUnavailable: string
    }
    strategy: string
    status: string
    statuses: { running: string; retrying: string; stopped: string }
    nextCheck: string
    failed: string
    stoppedAt: string
    stop: string
    stopAndSell: string
    sellFailed: string
    remove: string
    value: string
    return: string
    holding: string
    holdingAt: string
    cash: string
    missing: string
    issues: {
      noFunds: string
      noCoins: string
      refused: string
      soldByHand: string
    }
    rules: string
    trades: string
    tradeCount: string
    noTrades: string
    missed: string
    soldOnStop: string
    note: string
  }
  performance: {
    summary: string
    profit: string
    profitNote: string
    return: string
    returnNote: string
    value: string
    valueNote: string
    drawdown: string
    drawdownNote: string
    winRate: string
    winRateNote: string
    profitFactor: string
    profitFactorNote: string
    averageWin: string
    averageLoss: string
    best: string
    worst: string
    chart: string
    putIn: string
    failed: string
    loading: string
    bySymbol: string
    bySymbolNote: string
    symbol: string
    closed: string
    closedResult: string
    openResult: string
    fees: string
    total: string
    lossCovered: string
    noTrades: string
    trades: string
    tradesNote: string
    noClosed: string
    position: string
    quantity: string
    closePrice: string
    result: string
    showMore: string
  }
  ordersPanel: {
    strategies: string
    strategiesEmpty: string
    spot: string
    spotEmpty: string
    margin: string
    market: string
    type: string
    types: {
      limit: string
      stop: string
      stopLoss: string
      takeProfit: string
    }
    reduceOnly: string
    balance: string
    available: string
    avgCost: string
    value: string
    sellAll: string
    positions: string
    orders: string
    fills: string
    positionsEmpty: string
    ordersEmpty: string
    fillsEmpty: string
    symbol: string
    side: string
    size: string
    entry: string
    mark: string
    liquidationPrice: string
    price: string
    time: string
    liquidity: string
    fee: string
    unrealizedPnl: string
    realizedPnl: string
    long: string
    short: string
    buy: string
    sell: string
    maker: string
    taker: string
    liquidation: string
    close: string
    cancel: string
  }
  orderBook: {
    title: string
    price: string
    size: string
    total: string
    spread: string
    widenSpread: string
    narrowSpread: string
  }
  recentTrades: {
    title: string
    price: string
    size: string
    time: string
  }
}

interface IError {
  connectionError: string
  retry: string
  goToLogin: string
}

export interface ITranslations {
  pages: IPages
  nav: INav
  components: IComponents
  error: IError
}

export interface ILocaleService {
  getLocale(): Locale
  setLocale(newLocale: Locale): void
  getTranslation(key: string, values?: Record<string, unknown>): string
}

export interface LocaleState {
  locale: Locale
  setLocale(locale: Locale): void
}
