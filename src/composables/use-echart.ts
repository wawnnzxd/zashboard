import { gatedComputed, useVisibilityGate } from '@/composables/use-visibility-gate'
import { themeColorScheme, type ThemeColorScheme } from '@/helper/theme'
import { isMiddleScreen } from '@/helper/utils'
import { emoji, font, theme } from '@/store/settings'
import { useElementSize } from '@vueuse/core'
import { BarChart, LineChart, SankeyChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { debounce } from 'lodash-es'
import type { ComputedRef, Ref } from 'vue'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'

echarts.use([BarChart, LineChart, SankeyChart, GridComponent, TooltipComponent, CanvasRenderer])

export type EChart = echarts.ECharts
export type EChartOption = echarts.EChartsCoreOption

type ChartElementRef = Ref<HTMLElement | null | undefined>

export interface ChartTheme {
  seriesPrimary: string
  seriesPrimaryMuted: string
  seriesSecondary: string
  seriesSecondaryMuted: string
  grid: string
  border: string
  textMuted: string
  text: string
  surface: string
}

const CHART_COLOR_SCHEMES: Record<ThemeColorScheme, ChartTheme> = {
  light: {
    seriesPrimary: 'rgba(29, 29, 31, 0.6)',
    seriesPrimaryMuted: 'rgba(29, 29, 31, 0.3)',
    seriesSecondary: 'rgba(81, 104, 139, 0.75)',
    seriesSecondaryMuted: 'rgba(71, 85, 105, 0.28)',
    grid: 'rgba(29, 29, 31, 0.1)',
    border: 'rgba(29, 29, 31, 0.3)',
    textMuted: 'rgba(29, 29, 31, 0.6)',
    text: '#1d1d1f',
    surface: 'rgba(255, 255, 255, 0.7)',
  },
  dark: {
    seriesPrimary: 'rgba(245, 245, 247, 0.6)',
    seriesPrimaryMuted: 'rgba(245, 245, 247, 0.3)',
    seriesSecondary: 'rgba(148, 163, 184, 0.78)',
    seriesSecondaryMuted: 'rgba(148, 163, 184, 0.32)',
    grid: 'rgba(245, 245, 247, 0.1)',
    border: 'rgba(245, 245, 247, 0.3)',
    textMuted: 'rgba(245, 245, 247, 0.6)',
    text: '#f5f5f7',
    surface: 'rgba(29, 29, 31, 0.7)',
  },
}

const DESIRE_SERIES = {
  light: {
    seriesPrimary: '#00675e',
    seriesPrimaryMuted: 'rgba(0, 103, 94, 0.06)',
    seriesSecondary: '#355983',
    seriesSecondaryMuted: 'rgba(53, 89, 131, 0.06)',
  },
  dark: {
    seriesPrimary: '#77e2cc',
    seriesPrimaryMuted: 'rgba(119, 226, 204, 0.05)',
    seriesSecondary: '#a2c9fb',
    seriesSecondaryMuted: 'rgba(162, 201, 251, 0.05)',
  },
}

const getChartPalette = () => {
  const scheme = themeColorScheme.value
  const isDesire = theme.value === 'desire' || theme.value === 'desire-dark'
  return { ...CHART_COLOR_SCHEMES[scheme], ...(isDesire ? DESIRE_SERIES[scheme] : {}) }
}

export const useChartTheme = (chartRef: ChartElementRef) => {
  const colors = reactive<ChartTheme>(getChartPalette())
  const fontFamily = ref('')

  const updateFont = () => {
    if (!chartRef.value) return
    fontFamily.value = getComputedStyle(chartRef.value).fontFamily
  }

  onMounted(updateFont)
  watch([themeColorScheme, theme], () => Object.assign(colors, getChartPalette()), {
    flush: 'post',
  })
  watch([font, emoji], () => nextTick(updateFont))

  return { colors, fontFamily }
}

interface UseEChartOptions {
  paused?: Readonly<Ref<boolean>>
  isEmpty?: Readonly<Ref<boolean>>
  onInit?: (chart: EChart) => void | (() => void)
  // 秒级更新走这条数据通道(仅 series data / 轴时间窗),与 options 静态骨架分离:
  // 骨架只在主题/字体/系列结构变化时才全量下发,免去每拍重建整棵 option 树再全量 merge
  dataOptions?: ComputedRef<EChartOption>
  // 可见性门。组件若自己也要用它(例如按同一扇门冻结上游数据),就建一次传进来 ——
  // 各建各的等于同一个元素上挂两个 IntersectionObserver,两份真相还得靠人推理是否一致。
  hidden?: ComputedRef<boolean>
}

export const useEChart = (
  chartRef: ChartElementRef,
  options: ComputedRef<EChartOption>,
  { paused, isEmpty, onInit, dataOptions, hidden }: UseEChartOptions = {},
) => {
  const chart = shallowRef<EChart>()
  const { width, height } = useElementSize(chartRef)
  let removeInitListeners: (() => void) | undefined
  let touchTarget: HTMLElement | null = null

  // 图表滚出视口、整页退到后台、或用户按了暂停时,关掉这道门。
  // 门关着时 gatedComputed 不读上游 —— option 树与数据通道**根本不重算**(此前是照常算完
  // 再在 render 里早退,每秒白算一整棵 option);门本身是依赖,开门必然重算,
  // 所以「恢复时补一拍」不需要任何 pending 标志来记账。
  const hiddenGate = hidden ?? useVisibilityGate(chartRef)
  const closed = computed(() => hiddenGate.value || Boolean(paused?.value))
  const gatedOptions = gatedComputed(closed, () => options.value)
  const gatedData = dataOptions ? gatedComputed(closed, () => dataOptions.value) : undefined

  const render = () => {
    if (!chart.value || closed.value) return

    if (isEmpty?.value) {
      chart.value.clear()
      return
    }

    chart.value.setOption(gatedOptions.value)
    if (gatedData) {
      // 骨架全量下发(setOption 默认 merge)后补上当前数据,避免清空/重建后短暂无数据
      chart.value.setOption(gatedData.value)
    }
  }

  const renderData = () => {
    if (!chart.value || !gatedData || closed.value || isEmpty?.value) return

    chart.value.setOption(gatedData.value, { lazyUpdate: true })
  }

  const resize = debounce(() => {
    // 藏起来的容器(设置页里 v-show 掉的分类、display:none 的卡片)量出来是 0×0:
    // 这时 resize 只会让 ECharts 打一条「拿不到宽高」告警并白做一轮布局,等重新量到尺寸再做
    if (!width.value || !height.value) return
    chart.value?.resize()
  }, 100)

  const removeTouchListener = () => {
    touchTarget?.removeEventListener('touchend', hideTooltip)
    touchTarget = null
  }

  const hideTooltip = () => {
    chart.value?.dispatchAction({ type: 'hideTip' })
  }

  const syncTouchListener = () => {
    removeTouchListener()
    if (!isMiddleScreen.value || !chartRef.value) return

    touchTarget = chartRef.value
    touchTarget.addEventListener('touchend', hideTooltip)
  }

  watch(gatedOptions, render)
  if (gatedData) {
    watch(gatedData, renderData)
  }
  // 开门即补一拍:render 是幂等的,门关期间上游有没有变过都不必区分
  // (变过的话上面那两个 watch 也会因为引用变化而触发,重复一次 setOption 无副作用)。
  watch(closed, (isClosed) => {
    if (isClosed) return

    ensureChart()
    render()
  })
  watch([width, height], resize)
  watch(isMiddleScreen, syncTouchListener)
  if (isEmpty) {
    watch(isEmpty, render)
  }

  // 建实例推迟到「门第一次打开」:藏着的容器(设置页 v-show 起来的分类里的预览图、
  // 还没滚进视口的卡片)是 0×0 的,此时 init 只换来一条 ECharts 告警和一份等着 resize 的空画布,
  // 设置页一进去就白建三张。useElementVisibility 首值为 false,所以即便元素一挂出来就可见,
  // 也是 IntersectionObserver 首次回调时才建 —— 晚一帧,但每张图只建一次、建在有尺寸的容器上。
  const ensureChart = () => {
    if (chart.value || !chartRef.value) return

    chart.value = echarts.init(chartRef.value)
    removeInitListeners = onInit?.(chart.value) || undefined
    syncTouchListener()
  }

  onMounted(() => {
    if (closed.value) return

    ensureChart()
    render()
  })

  onUnmounted(() => {
    resize.cancel()
    removeTouchListener()
    removeInitListeners?.()
    chart.value?.dispose()
    chart.value = undefined
  })

  return {
    chart,
    render,
    resize: () => {
      resize.cancel()
      chart.value?.resize()
    },
  }
}

export { echarts }
