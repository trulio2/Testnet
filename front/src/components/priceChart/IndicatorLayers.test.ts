import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IChartApi, ISeriesApi } from 'lightweight-charts'
import type {
  Candle,
  Indicator,
  IndicatorComputations,
  PivotPeriodLevels
} from '@/types'
import {
  computeBollinger,
  computeIchimoku,
  computeMacd,
  computeMovingAverage,
  computeRsi,
  createDefaultSettings
} from '@/utils'
import type { ChartPane } from './ChartPanes'
import { type PivotDrawOptions, PivotsPrimitive } from './chartPrimitives'
import { IndicatorLayers } from './IndicatorLayers'
import { toHistogramData } from './oscillators'

const candle = (time: number, close = 100): Candle => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1
})

const movingAverage = (id = 1, length = 1): Indicator => ({
  id,
  type: 'movingAverage',
  visible: true,
  settings: { ...createDefaultSettings('movingAverage'), length }
})

const ichimoku = (): Indicator => ({
  id: 2,
  type: 'ichimoku',
  visible: true,
  settings: {
    ...createDefaultSettings('ichimoku'),
    conversionPeriods: 1,
    basePeriods: 1,
    laggingPeriods: 1,
    displacement: 2
  }
})

const pivots = (): Indicator => ({
  id: 3,
  type: 'pivots',
  visible: true,
  settings: createDefaultSettings('pivots')
})

function setup(periods: PivotPeriodLevels[] = []) {
  const lines: {
    setData: ReturnType<typeof vi.fn>
    applyOptions: ReturnType<typeof vi.fn>
    attachPrimitive: ReturnType<typeof vi.fn>
    detachPrimitive: ReturnType<typeof vi.fn>
  }[] = []
  const createSeries = vi.fn(() => {
    const line = {
      setData: vi.fn(),
      applyOptions: vi.fn(),
      attachPrimitive: vi.fn(),
      detachPrimitive: vi.fn(),
      createPriceLine: vi.fn(() => ({ applyOptions: vi.fn() }))
    }

    lines.push(line)

    return line
  })
  const chart = {
    addLineSeries: createSeries,
    removeSeries: vi.fn()
  }
  const paneLegend = vi.fn()
  const panes = {
    add: vi.fn((): ChartPane => ({
      chart: {
        addLineSeries: createSeries,
        addHistogramSeries: createSeries
      } as unknown as IChartApi,
      link: vi.fn(),
      setLegend: paneLegend
    })),
    remove: vi.fn(),
    sync: vi.fn()
  }
  const candleSeries = { attachPrimitive: vi.fn(), detachPrimitive: vi.fn() }
  const computations: IndicatorComputations = {
    computeMovingAverage,
    computeIchimoku,
    computeBollinger,
    computeRsi,
    computeMacd,
    loadPivotLevels: async () => periods,
    getTimeframeSeconds: () => 50
  }
  const layers = new IndicatorLayers(
    chart as unknown as IChartApi,
    candleSeries as unknown as ISeriesApi<'Candlestick'>,
    panes,
    computations,
    '11px mono'
  )

  layers.setContext({
    symbol: 'BTCUSD',
    timeframe: '1m',
    priceDecimals: 2,
    formatPrice: String,
    formatNumber: (value, decimals) => value.toFixed(decimals),
    getLabel: ({ type }) => type
  })

  const lastData = (index: number) => lines[index].setData.mock.lastCall?.[0]

  return { layers, chart, candleSeries, lines, lastData, panes, paneLegend }
}

describe('IndicatorLayers', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates a line per moving average, for repeated indicators too', () => {
    const { layers, chart, lastData } = setup()

    layers.setCandles([candle(60, 1), candle(120, 3)])
    layers.setIndicators([movingAverage(1, 1), movingAverage(2, 2)])

    expect(chart.addLineSeries).toHaveBeenCalledTimes(2)
    expect(lastData(0)).toEqual([
      { time: 60, value: 1 },
      { time: 120, value: 3 }
    ])
    expect(lastData(1)).toEqual([{ time: 120, value: 2 }])
  })

  it('does not recreate a line when its settings change', () => {
    const { layers, chart } = setup()

    layers.setIndicators([movingAverage(1, 1)])
    layers.setIndicators([movingAverage(1, 5)])

    expect(chart.addLineSeries).toHaveBeenCalledTimes(1)
  })

  it('applies live candles at most once a second', () => {
    const { layers, lines, lastData } = setup()

    layers.setCandles([candle(60, 1)])
    layers.setIndicators([movingAverage()])

    const callsBefore = lines[0].setData.mock.calls.length

    layers.updateCandle(candle(60, 2))
    layers.updateCandle(candle(60, 3))

    expect(lines[0].setData.mock.calls.length).toBe(callsBefore)

    vi.advanceTimersByTime(1000)

    expect(lines[0].setData.mock.calls.length).toBe(callsBefore + 1)
    expect(lastData(0)).toEqual([{ time: 60, value: 3 }])
  })

  it('adds a new candle when the time moves on', () => {
    const { layers, lastData } = setup()

    layers.setCandles([candle(60, 1)])
    layers.setIndicators([movingAverage()])
    layers.updateCandle(candle(120, 5))
    vi.advanceTimersByTime(1000)

    expect(lastData(0)).toEqual([
      { time: 60, value: 1 },
      { time: 120, value: 5 }
    ])
  })

  it('removes the series of a removed indicator', () => {
    const { layers, chart, lines } = setup()

    layers.setIndicators([movingAverage()])
    layers.setIndicators([])

    expect(chart.removeSeries).toHaveBeenCalledWith(lines[0])
  })

  it('clears a hidden indicator so it stops extending the time scale', () => {
    const { layers, lines, lastData } = setup()

    layers.setCandles([candle(60)])
    layers.setIndicators([{ ...movingAverage(), visible: false }])

    expect(lastData(0)).toEqual([])
    expect(lines[0].applyOptions).toHaveBeenLastCalledWith(
      expect.objectContaining({ visible: false })
    )
  })

  it('draws ichimoku as five lines with the cloud on span A', () => {
    const { layers, chart, lines, lastData } = setup()

    layers.setCandles([candle(60, 10), candle(120, 20)])
    layers.setIndicators([ichimoku()])

    expect(chart.addLineSeries).toHaveBeenCalledTimes(5)
    expect(lines[3].attachPrimitive).toHaveBeenCalledTimes(1)
    // Displacement 2 leads by one candle, into the future past 120.
    expect(lastData(3)).toEqual([
      { time: 120, value: 10 },
      { time: 180, value: 20 }
    ])
  })

  it('fills between the bands of Bollinger', () => {
    const { layers, chart, lines, lastData } = setup()
    const bollinger: Indicator = {
      id: 4,
      type: 'bollinger',
      visible: true,
      settings: { ...createDefaultSettings('bollinger'), length: 2 }
    }

    layers.setCandles([candle(60, 10), candle(120, 20)])
    layers.setIndicators([bollinger])

    expect(lines[0].attachPrimitive).toHaveBeenCalledTimes(1)
    expect([0, 1, 2].map((index) => lastData(index)[0].value)).toEqual([
      25, 15, 5
    ])

    layers.setIndicators([])

    expect(lines[0].detachPrimitive).toHaveBeenCalledTimes(1)
    expect(chart.removeSeries).toHaveBeenCalledTimes(3)
  })

  describe('below the candles', () => {
    const rsi = (visible = true): Indicator => ({
      id: 5,
      type: 'rsi',
      visible,
      settings: { ...createDefaultSettings('rsi'), length: 2 }
    })
    const macd = (): Indicator => ({
      id: 6,
      type: 'macd',
      visible: true,
      settings: {
        ...createDefaultSettings('macd'),
        fastLength: 1,
        slowLength: 2,
        signalLength: 1
      }
    })
    const candles = [candle(60, 10), candle(120, 13), candle(180, 12)]

    it('has a point for every candle, so it lines up with them', () => {
      const { layers, chart, lastData, panes } = setup()

      layers.setCandles(candles)
      layers.setIndicators([rsi()])

      expect(panes.add).toHaveBeenCalledWith(5)
      expect(chart.removeSeries).not.toHaveBeenCalled()
      expect(lastData(0)).toEqual([
        { time: 60 },
        { time: 120 },
        { time: 180, value: 75 }
      ])
      expect(panes.sync).toHaveBeenCalled()
    })

    it('shows the values of the last candle or the one pointed at', () => {
      const { layers, paneLegend } = setup()

      layers.setCandles(candles)
      layers.setIndicators([rsi()])

      const { color } = createDefaultSettings('rsi')

      expect(paneLegend).toHaveBeenLastCalledWith('rsi', [
        { color, text: '75.00' }
      ])

      layers.setHovered(0)

      expect(paneLegend).toHaveBeenLastCalledWith('rsi', [{ color, text: '—' }])
    })

    it('fades the bars of the histogram while they shrink', () => {
      const values = [undefined, 1, 3, 2, -1, -2, -1]
      const data = toHistogramData(
        values.map((_, index) => candle(index)),
        values,
        { histogramUpColor: '#00ff00', histogramDownColor: '#ff0000' }
      )

      expect(data.map((bar) => ('color' in bar ? bar.color : null))).toEqual([
        null,
        '#00ff00',
        '#00ff00',
        '#00ff0080',
        '#ff0000',
        '#ff0000',
        '#ff000080'
      ])
    })

    it('closes while hidden and opens again', () => {
      const { layers, panes } = setup()

      layers.setCandles(candles)
      layers.setIndicators([rsi(), macd()])
      layers.setIndicators([rsi(false), macd()])

      expect(panes.remove).toHaveBeenCalledTimes(1)

      layers.setIndicators([rsi(), macd()])

      expect(panes.add).toHaveBeenCalledTimes(3)

      layers.dispose()

      expect(panes.remove).toHaveBeenCalledTimes(3)
    })
  })

  it('detaches and removes everything on dispose', () => {
    const { layers, chart, lines, candleSeries } = setup()

    layers.setIndicators([ichimoku(), pivots()])
    layers.dispose()

    expect(lines[3].detachPrimitive).toHaveBeenCalledTimes(1)
    expect(chart.removeSeries).toHaveBeenCalledTimes(5)
    expect(candleSeries.detachPrimitive).toHaveBeenCalledTimes(1)
  })

  it('stops a pending refresh on dispose', () => {
    const { layers, lines } = setup()

    layers.setIndicators([movingAverage()])
    layers.updateCandle(candle(60))
    layers.dispose()

    const calls = lines[0].setData.mock.calls.length

    vi.advanceTimersByTime(5000)

    expect(lines[0].setData.mock.calls.length).toBe(calls)
  })

  describe('pivots', () => {
    const drawOptions = async (
      periods: PivotPeriodLevels[],
      candles: Candle[],
      indicator: Indicator = pivots()
    ) => {
      const spy = vi.spyOn(PivotsPrimitive.prototype, 'setData')
      const { layers } = setup(periods)

      layers.setCandles(candles)
      layers.setIndicators([indicator])
      await vi.advanceTimersByTimeAsync(0)

      const options = spy.mock.lastCall?.[0] as PivotDrawOptions | null

      spy.mockRestore()

      return options
    }

    it('spans each period from its start to the next one', async () => {
      const options = await drawOptions(
        [
          { startTime: 100, endTime: 200, levels: { P: 1 } },
          { startTime: 200, endTime: 250, levels: { P: 2 } }
        ],
        [candle(100), candle(150), candle(200), candle(250)]
      )

      expect(options?.segments.map((s) => [s.startTime, s.endTime])).toEqual([
        [100, 200],
        [200, 250]
      ])
    })

    it('extends a running period past the last candle to where it ends', async () => {
      const options = await drawOptions(
        [{ startTime: 200, endTime: 500, levels: { P: 2 } }],
        [candle(200), candle(250)]
      )

      expect(options?.segments[0]).toMatchObject({
        startTime: 200,
        endTime: 250,
        barsBeyond: 5
      })
    })

    it('does not extend a period that already finished', async () => {
      const options = await drawOptions(
        [{ startTime: 100, endTime: 200, levels: { P: 1 } }],
        [candle(100), candle(150), candle(200), candle(250)]
      )

      expect(options?.segments[0].barsBeyond).toBe(0)
    })

    it('moves a period start onto the next candle on screen', async () => {
      const options = await drawOptions(
        [{ startTime: 110, endTime: 220, levels: { P: 1 } }],
        [candle(100), candle(160), candle(220)]
      )

      expect(options?.segments[0].startTime).toBe(160)
    })

    it('starts at the first candle when the period began before them', async () => {
      const options = await drawOptions(
        [{ startTime: 50, endTime: 160, levels: { P: 1 } }],
        [candle(100), candle(160)]
      )

      expect(options?.segments[0].startTime).toBe(100)
    })

    it('skips a period that ended before the loaded candles', async () => {
      const options = await drawOptions(
        [{ startTime: 10, endTime: 100, levels: { P: 1 } }],
        [candle(100), candle(160)]
      )

      expect(options?.segments).toEqual([])
    })

    it('leaves out levels switched off in the settings', async () => {
      const base = createDefaultSettings('pivots')
      const options = await drawOptions(
        [{ startTime: 100, endTime: 200, levels: { P: 1, R1: 2 } }],
        [candle(100)],
        {
          id: 3,
          type: 'pivots',
          visible: true,
          settings: {
            ...base,
            levels: { ...base.levels, R1: { color: '#000000', visible: false } }
          }
        }
      )

      expect(options?.segments[0].levels.map((level) => level.name)).toEqual([
        'P'
      ])
    })

    it('clears the drawing when hidden', async () => {
      const options = await drawOptions(
        [{ startTime: 100, endTime: 200, levels: { P: 1 } }],
        [candle(100)],
        { ...pivots(), visible: false }
      )

      expect(options).toBeNull()
    })
  })
})
