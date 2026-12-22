import type {
  IChartApi,
  ISeriesApi,
  LogicalRange,
  SeriesType,
  Time
} from 'lightweight-charts'

interface LinkedChart {
  chart: IChartApi
  // Its crosshair follows this one's values while another chart is pointed at.
  series: ISeriesApi<SeriesType>
  stop: () => void
}

interface Hovered {
  chart: IChartApi
  index: number
  time: Time
}

// Pressed or scrolled, so not by only passing over a chart.
const LEADING_EVENTS = ['pointerdown', 'pointermove', 'touchmove', 'wheel']

const isPassingOver = (event: Event) =>
  event.type === 'pointermove' && (event as PointerEvent).buttons === 0

// Keeps charts with the same candles together: scrolling or zooming one moves the
// others, and so does the crosshair.
export class ChartLink {
  private charts: LinkedChart[] = []
  // Only the chart being used leads. If each followed the others, an old position
  // from one could undo a new one from another.
  private leader: IChartApi | null = null
  private hovered: Hovered | null = null

  constructor(private onHover: (index: number | null) => void) {}

  public add(chart: IChartApi, series: ISeriesApi<SeriesType>) {
    const element = chart.chartElement()
    const timeScale = chart.timeScale()
    const lead = (event: Event) => {
      if (!isPassingOver(event)) this.leader = chart
    }
    const handleRange = (range: LogicalRange | null) => {
      if (range && this.leader === chart) {
        this.moveOthers(chart, range)
      } else if (this.hovered) {
        // It was placed before this chart caught up with the one being dragged.
        this.placeCrosshair(member, this.hovered)
      }
    }
    const handleCrosshair: Parameters<
      IChartApi['subscribeCrosshairMove']
    >[0] = ({ logical, point, sourceEvent, time }) => {
      // Only a real pointer has an event. New prices move a placed one too.
      if (point && !sourceEvent && this.hovered?.chart !== chart) return

      this.hovered =
        time === undefined || logical === undefined
          ? null
          : { chart, index: logical, time }

      for (const other of this.charts) {
        if (other !== member) this.placeCrosshair(other, this.hovered)
      }

      this.onHover(this.hovered?.index ?? null)
    }
    const member: LinkedChart = {
      chart,
      series,
      stop: () => {
        timeScale.unsubscribeVisibleLogicalRangeChange(handleRange)
        chart.unsubscribeCrosshairMove(handleCrosshair)

        for (const event of LEADING_EVENTS) {
          element.removeEventListener(event, lead, { capture: true })
        }
      }
    }

    for (const event of LEADING_EVENTS) {
      element.addEventListener(event, lead, { capture: true, passive: true })
    }

    timeScale.subscribeVisibleLogicalRangeChange(handleRange)
    chart.subscribeCrosshairMove(handleCrosshair)
    this.charts.push(member)
  }

  // Before the chart itself is removed.
  public remove(chart: IChartApi) {
    this.charts.find((member) => member.chart === chart)?.stop()
    this.charts = this.charts.filter((member) => member.chart !== chart)

    if (this.leader === chart) this.leader = null
    if (this.hovered?.chart === chart) this.hovered = null
  }

  // Moves the others to where this one is, and has them follow it from there.
  public follow(chart: IChartApi) {
    const range = chart.timeScale().getVisibleLogicalRange()

    this.leader = chart

    if (range) this.moveOthers(chart, range)
  }

  // Moves every chart, whichever was used last.
  public move(range: { from: number; to: number }) {
    for (const { chart } of this.charts) {
      chart.timeScale().setVisibleLogicalRange(range)
    }
  }

  private moveOthers(chart: IChartApi, range: LogicalRange) {
    for (const other of this.charts) {
      // One without candles yet has no range to move.
      if (
        other.chart !== chart &&
        other.chart.timeScale().getVisibleLogicalRange()
      ) {
        other.chart.timeScale().setVisibleLogicalRange(range)
      }
    }
  }

  private placeCrosshair(
    { chart, series }: LinkedChart,
    hovered: Hovered | null
  ) {
    if (hovered?.chart === chart) return

    const point = hovered && series.dataByIndex(hovered.index)
    const value =
      point && 'close' in point
        ? point.close
        : point && 'value' in point
          ? point.value
          : undefined

    if (hovered && value !== undefined) {
      chart.setCrosshairPosition(value, hovered.time, series)
    } else {
      chart.clearCrosshairPosition()
    }
  }
}
