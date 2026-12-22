import type { IChartApi, ISeriesApi, SeriesType } from 'lightweight-charts'
import type { CandleChart } from './candleChart'
import { createPaneChart } from './candleChart'
import type { ChartLink } from './chartLink'

export interface PaneValue {
  color: string
  text: string
}

export interface ChartPane {
  chart: IChartApi
  // Has it move along with the other charts, once it has a series to follow.
  link: (series: ISeriesApi<SeriesType>) => void
  setLegend: (label: string, values: PaneValue[]) => void
}

interface OpenPane extends ChartPane {
  element: HTMLElement
  order: number
}

// Smaller charts below the candles, for what isn't measured in prices.
export class ChartPanes {
  private panes: OpenPane[] = []

  constructor(
    private main: CandleChart,
    private container: HTMLElement,
    // Can have other charts too.
    private link: ChartLink,
    private scaleWidth = 0
  ) {
    this.link.add(main.chart, main.candles)
    main.chart.timeScale().subscribeSizeChange(this.alignScales)
  }

  // Lower orders come first.
  public add(order: number): ChartPane {
    const element = document.createElement('div')
    const legend = document.createElement('p')

    element.className = 'chart-pane'
    element.style.order = String(order)
    legend.className = 'chart-pane-legend'
    this.container.append(element)

    const chart = createPaneChart(element)

    element.append(legend)
    chart.timeScale().subscribeSizeChange(this.alignScales)
    chart.applyOptions({ rightPriceScale: { minimumWidth: this.scaleWidth } })

    const pane: OpenPane = {
      chart,
      element,
      order,
      link: (series) => this.link.add(chart, series),
      setLegend: (label, values) => {
        legend.replaceChildren(
          label,
          ...values.map(({ color, text }) => {
            const value = document.createElement('span')
            const swatch = document.createElement('i')

            swatch.style.background = color
            value.append(swatch, text)

            return value
          })
        )
      }
    }

    this.panes.push(pane)
    this.placeTimeAxis()

    return pane
  }

  public remove(pane: ChartPane) {
    const open = this.panes.find((item) => item === pane)

    if (!open) return

    this.panes = this.panes.filter((item) => item !== open)
    this.link.remove(open.chart)
    open.chart.remove()
    open.element.remove()
    this.placeTimeAxis()
  }

  // New candles can move each chart a little differently.
  public sync() {
    if (this.panes.length > 0) this.link.follow(this.main.chart)
  }

  public dispose() {
    for (const pane of [...this.panes]) this.remove(pane)

    this.main.chart.timeScale().unsubscribeSizeChange(this.alignScales)
    this.link.remove(this.main.chart)
  }

  // Only below the last chart, because all of them share it.
  private placeTimeAxis() {
    const last = this.panes.reduce<OpenPane | null>(
      (found, pane) => (found && found.order > pane.order ? found : pane),
      null
    )

    this.main.chart.applyOptions({ timeScale: { visible: !last } })

    for (const pane of this.panes) {
      pane.chart.applyOptions({ timeScale: { visible: pane === last } })
      pane.element.classList.toggle('has-time-axis', pane === last)
    }
  }

  // The same time is at the same place in each only when their scales are as wide.
  private alignScales = () => {
    if (this.panes.length === 0) return

    const charts = [this.main, ...this.panes].map(({ chart }) => chart)
    const width = Math.max(
      ...charts.map((chart) => chart.priceScale('right').width())
    )

    if (width <= this.scaleWidth) return

    this.scaleWidth = width

    for (const chart of charts) {
      chart.applyOptions({ rightPriceScale: { minimumWidth: width } })
    }
  }
}
