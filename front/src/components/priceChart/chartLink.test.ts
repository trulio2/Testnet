import { describe, expect, it, vi } from 'vitest'
import type { IChartApi, ISeriesApi, SeriesType } from 'lightweight-charts'
import { ChartLink } from './chartLink'

type Handler = (value: unknown) => void

function createChart(range: object | null = { from: 0, to: 10 }) {
  const listeners = new Map<string, Handler>()
  let onRange: Handler = () => {}
  let onCrosshair: Handler = () => {}
  const timeScale = {
    getVisibleLogicalRange: () => range,
    setVisibleLogicalRange: vi.fn(),
    subscribeVisibleLogicalRangeChange: (handler: Handler) => {
      onRange = handler
    },
    unsubscribeVisibleLogicalRangeChange: vi.fn()
  }
  const chart = {
    chartElement: () => ({
      addEventListener: (type: string, handler: Handler) =>
        listeners.set(type, handler),
      removeEventListener: (type: string) => listeners.delete(type)
    }),
    timeScale: () => timeScale,
    subscribeCrosshairMove: (handler: Handler) => {
      onCrosshair = handler
    },
    unsubscribeCrosshairMove: vi.fn(),
    setCrosshairPosition: vi.fn(),
    clearCrosshairPosition: vi.fn()
  }
  // Only the first five candles have a value.
  const series = {
    dataByIndex: (index: number) => (index < 5 ? { value: index * 10 } : null)
  }

  return {
    chart: chart as unknown as IChartApi,
    series: series as unknown as ISeriesApi<SeriesType>,
    mocks: chart,
    timeScale,
    use: (type: string, buttons = 0) =>
      listeners.get(type)?.({ type, buttons }),
    scroll: (next: object) => onRange(next),
    point: (move: object) => onCrosshair(move)
  }
}

function setup() {
  const onHover = vi.fn()
  const link = new ChartLink(onHover)
  const first = createChart()
  const second = createChart()

  link.add(first.chart, first.series)
  link.add(second.chart, second.series)

  return { link, first, second, onHover }
}

const range = { from: 3, to: 8 }

describe('scrolling', () => {
  it('moves the others only from the chart being used', () => {
    const { first, second } = setup()

    first.use('pointermove')
    first.scroll(range)

    expect(second.timeScale.setVisibleLogicalRange).not.toHaveBeenCalled()

    first.use('wheel')
    first.scroll(range)
    // The other one repeating it must not send it back.
    second.scroll(range)

    expect(second.timeScale.setVisibleLogicalRange).toHaveBeenCalledWith(range)
    expect(first.timeScale.setVisibleLogicalRange).not.toHaveBeenCalled()

    second.use('pointermove', 1)
    second.scroll(range)

    expect(first.timeScale.setVisibleLogicalRange).toHaveBeenCalledWith(range)
  })

  it('has the others follow a chart, except those without candles', () => {
    const { link, first, second } = setup()
    const empty = createChart(null)

    link.add(empty.chart, empty.series)
    second.use('pointerdown')
    link.follow(first.chart)

    expect(second.timeScale.setVisibleLogicalRange).toHaveBeenCalledWith({
      from: 0,
      to: 10
    })
    expect(empty.timeScale.setVisibleLogicalRange).not.toHaveBeenCalled()

    first.scroll(range)

    expect(second.timeScale.setVisibleLogicalRange).toHaveBeenLastCalledWith(
      range
    )
  })

  it('leaves a removed chart alone', () => {
    const { link, first, second } = setup()

    link.remove(second.chart)
    link.move(range)

    expect(first.timeScale.setVisibleLogicalRange).toHaveBeenCalledWith(range)
    expect(second.timeScale.setVisibleLogicalRange).not.toHaveBeenCalled()
  })
})

describe('the crosshair', () => {
  const at = (logical: number) => ({
    logical,
    time: logical * 60,
    point: {},
    sourceEvent: {}
  })

  it('goes to the same candle in the others', () => {
    const { first, onHover, second } = setup()

    first.point(at(2))

    expect(second.mocks.setCrosshairPosition).toHaveBeenCalledWith(
      20,
      120,
      second.series
    )
    expect(onHover).toHaveBeenLastCalledWith(2)

    first.point(at(7))

    expect(second.mocks.clearCrosshairPosition).toHaveBeenCalledTimes(1)

    first.point({})

    expect(second.mocks.clearCrosshairPosition).toHaveBeenCalledTimes(2)
    expect(onHover).toHaveBeenLastCalledWith(null)
  })

  it('ignores a crosshair that was placed, but not new prices under a real one', () => {
    const { first, onHover, second } = setup()

    first.point(at(2))
    second.point({ ...at(3), sourceEvent: undefined })

    expect(onHover).toHaveBeenCalledTimes(1)

    first.point({ ...at(2), sourceEvent: undefined })

    expect(onHover).toHaveBeenCalledTimes(2)
  })
})
