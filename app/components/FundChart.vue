<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { Hs300PenetrationDailySeries } from '~~/shared/hs300Penetration'
import type { SectorAlignedData, SubPanel } from './strategy-charts/panels'
import type { EstimatePoint, RsiChartData } from '~/types/chart'
import type { HoldingHistoryPoint } from '~/types/holding'
import type { SectorCapitalHistoryResponse } from '~/types/sector'
import { alignDailyToDates } from '~~/shared/hs300Penetration'
import { COST_LINE_SERIES_COLOR, COST_LINE_SERIES_NAME, PENETRATION_SERIES_COLOR, PENETRATION_SERIES_NAME } from '~/constants/chart'
import { formatCurrency } from '~/utils/format'
import { STRENGTH_COLOR_NEG, STRENGTH_COLOR_POS } from '~/utils/sectorStyle'
import { buildChartLayout, chartHeightClass as resolveChartHeightClass } from './strategy-charts/layout'
import { buildTransactionBarSeries, mapSignalsToMarkPoints, mapTransactionsToMarkPoints } from './strategy-charts/marks'
import { buildRsiPanel, buildSectorPanels } from './strategy-charts/panels'
import { buildTooltipFormatter } from './strategy-charts/tooltipFormatter'

const props = defineProps<{
  history: HoldingHistoryPoint[]
  signals: any[]
  transactions?: any[]
  title: string
  dataZoomStart: number
  dataZoomEnd: number
  /** 板块主力行为历史（可选）。传入后将以子图形式叠加在走势图下方，与净值共享同一条时间轴 */
  sectorHistory?: SectorCapitalHistoryResponse['history']
  /** RSI 策略数据（可选）。传入后将以子图形式叠加在走势图下方，与净值共享同一条时间轴 */
  rsiData?: RsiChartData
  /** 当日盘中估值点（可选）。估值日期晚于历史最后净值日期时，以虚线延伸到该估值点 */
  estimate?: EstimatePoint
  /**
   * 沪深300基金占比日频估算序列（可选）。
   * 传入后在主图叠加一条占比折线（右侧独立 % 轴），与净值共享时间轴便于对比走势。
   */
  penetrationDaily?: Hs300PenetrationDailySeries
  /** 用户持仓成本价（可选）。传入后在主图叠加一条水平「我的成本」虚线，直观对比当前净值的盈亏 */
  costPrice?: number | null
}>()

const emit = defineEmits(['signal-click', 'transaction-click'])

const hasSector = computed(() => {
  const h = props.sectorHistory
  return !!h && h.dates.length > 0
})

const hasRsi = computed(() => {
  const r = props.rsiData
  return !!r && r.dates.length > 0
})

// 沪深300基金占比叠加线：仅在拿到有效日频序列时展示，加载失败/为空不影响主图
const hasPenetration = computed(() => {
  const d = props.penetrationDaily
  return !!d && d.dates.length > 0 && d.ratio.length > 0
})

// 图表总高度随子图组合自适应
const chartHeightClass = computed(() =>
  resolveChartHeightClass(hasRsi.value, hasSector.value),
)

const colorMode = useColorMode()
provide(THEME_KEY, computed(() => colorMode.value === 'dark'
  ? 'dark'
  : 'default'))

const chartOption = computed<EChartsOption>(() => {
  const isDark = colorMode.value === 'dark'
  const textColor = isDark ? '#d1d5db' : '#374151'
  const gridColor = isDark ? '#4b5563' : '#e5e7eb'

  // --- 基金走势：按日期建索引 ---
  const fundByDate = new Map<string, HoldingHistoryPoint>()
  props.history.forEach(p => fundByDate.set(p.date, p))

  // --- 当日估值延伸点：仅当估值日期晚于历史最后净值日期（官方净值未出）时展示 ---
  const lastHistoryDate = props.history.length > 0
    ? props.history[props.history.length - 1]!.date
    : ''
  // 估值日期统一为 yyyy-MM-dd：上游实测带 "HH:mm:ss" 后缀(如 "2026-08-27 16:04:00")，
  // 与净值/板块日期字符串不一致时 Set 去重失效，时间轴会重复出现同一天
  const rawEstimateDate = props.estimate?.date ?? ''
  const estimateDate = /^\d{4}-\d{2}-\d{2}/.test(rawEstimateDate)
    ? rawEstimateDate.slice(0, 10)
    : rawEstimateDate
  const estimatePoint = props.estimate && lastHistoryDate && estimateDate > lastHistoryDate
    ? { ...props.estimate, date: estimateDate }
    : null

  // 估值延伸段配色：红涨绿跌(A 股口径)。上游未给涨跌幅时用最后净值点反推，
  // 保证末端空心圆点/虚线/百分比标签始终有颜色和数值。
  const lastHistoryNav = lastHistoryDate
    ? fundByDate.get(lastHistoryDate)?.nav ?? null
    : null
  const estimateGrowthRate = estimatePoint
    ? (estimatePoint.growthRate
      ?? (lastHistoryNav != null && lastHistoryNav > 0
        ? ((estimatePoint.nav - lastHistoryNav) / lastHistoryNav) * 100
        : null))
    : null
  const estimateColor = estimateGrowthRate == null
    ? '#5070dd' // 无涨跌幅信息时沿用净值线配色
    : (estimateGrowthRate >= 0
        ? STRENGTH_COLOR_POS
        : STRENGTH_COLOR_NEG)

  // --- 统一时间轴：基金日期 ∪ 板块日期 ∪ RSI 日期 ∪ 估值日期（yyyy-MM-dd 字符串排序即等价于时间排序） ---
  const fundDates = props.history.map(p => p.date)
  const sectorDates = hasSector.value
    ? props.sectorHistory!.dates
    : []
  const rsiDates = hasRsi.value
    ? props.rsiData!.dates
    : []
  const estimateDates = estimatePoint
    ? [estimatePoint.date]
    : []
  const allDates = (hasSector.value || hasRsi.value || estimatePoint)
    ? Array.from(new Set([
        ...fundDates,
        ...sectorDates,
        ...rsiDates,
        ...estimateDates,
      ])).sort()
    : fundDates

  // 基金序列对齐到 allDates（板块独有日期补 null）
  const pointAt = (d: string) => fundByDate.get(d)
  const navData = allDates.map(d => pointAt(d)?.nav ?? null)
  const ma5Data = allDates.map(d => pointAt(d)?.ma5 ?? null)
  const ma10Data = allDates.map(d => pointAt(d)?.ma10 ?? null)
  const ma20Data = allDates.map(d => pointAt(d)?.ma20 ?? null)
  const ma120Data = allDates.map(d => pointAt(d)?.ma120 ?? null)

  const transactionBarSeries = buildTransactionBarSeries(props.transactions, allDates)

  // --- 沪深300基金占比（可选）：对齐到统一时间轴，主图叠加一条折线（右侧独立 % 轴） ---
  const penetrationAligned = hasPenetration.value
    ? alignDailyToDates(allDates, props.penetrationDaily!)
    : []
  const penetrationData = penetrationAligned.map(point => point
    ? Number(point.ratio.toFixed(4))
    : null)
  const penetrationSeries = hasPenetration.value
    ? [
        {
          name: PENETRATION_SERIES_NAME,
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 2,
          data: penetrationData,
          showSymbol: false,
          smooth: true,
          connectNulls: true,
          z: 4,
          lineStyle: { width: 1.5, color: PENETRATION_SERIES_COLOR },
          itemStyle: { color: PENETRATION_SERIES_COLOR },
        },
      ]
    : []
  // 主图第三个 Y 轴：占比（%）。不画轴线/分隔线，仅用彩色刻度标签，避免与净值/金额轴混淆
  const penetrationYAxis = hasPenetration.value
    ? {
        type: 'value',
        scale: true,
        position: 'right',
        offset: 56,
        name: '占比',
        nameTextStyle: { color: PENETRATION_SERIES_COLOR, fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: PENETRATION_SERIES_COLOR, fontSize: 10, formatter: '{value}%' },
        splitLine: { show: false },
      }
    : null

  // --- 「我的成本」抽象买入线（可选）：持仓成本价水平虚线，净值高于成本即盈利、低于即亏损 ---
  const costPrice = props.costPrice != null && props.costPrice > 0
    ? props.costPrice
    : null
  // 线尾盈亏标注的基准净值：优先当日盘中估值，否则取最后一个有净值的交易日
  const lastNavValue = estimatePoint?.nav
    ?? [...navData].reverse().find((v): v is number => v != null)
    ?? null
  const costProfitRate = costPrice != null && lastNavValue != null
    ? ((lastNavValue - costPrice) / costPrice) * 100
    : null
  const costSeries = costPrice != null
    ? [
        {
          name: COST_LINE_SERIES_NAME,
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          // 常量序列铺满统一时间轴，同时保证成本价始终进入 Y 轴可视范围
          data: allDates.map(() => costPrice),
          showSymbol: false,
          connectNulls: true,
          silent: true,
          z: 2,
          lineStyle: { type: 'dashed', width: 1.5, color: COST_LINE_SERIES_COLOR },
          itemStyle: { color: COST_LINE_SERIES_COLOR },
          // 线尾标注成本价与相对最新净值的盈亏幅度（红涨绿跌）
          endLabel: {
            show: true,
            formatter: () => {
              const sign = costProfitRate != null && costProfitRate >= 0
                ? '+'
                : ''
              return costProfitRate != null
                ? `成本 ${costPrice.toFixed(4)} (${sign}${costProfitRate.toFixed(2)}%)`
                : `成本 ${costPrice.toFixed(4)}`
            },
            color: costProfitRate == null
              ? COST_LINE_SERIES_COLOR
              : (costProfitRate >= 0
                  ? STRENGTH_COLOR_POS
                  : STRENGTH_COLOR_NEG),
            fontSize: 11,
            offset: [4, 0],
          },
        },
      ]
    : []

  // --- 板块主力行为数据（可选）：按日期建索引并对齐到 allDates ---
  const sectorByDate = new Map<string, SectorAlignedData>()
  if (hasSector.value) {
    const h = props.sectorHistory!
    h.dates.forEach((d, i) => {
      sectorByDate.set(d, {
        strength: h.mainStrength[i] ?? null,
        capital: h.mainCapital[i] ?? null,
        hidden: h.mainHidden[i] ?? null,
        retail: h.retailCapital[i] ?? null,
        action: h.actions[i] ?? '',
      })
    })
  }

  // --- RSI 策略数据（可选）：按日期建索引并对齐到 allDates ---
  const rsiByDate = new Map<string, number | null>()
  if (hasRsi.value) {
    props.rsiData!.dates.forEach((d, i) => {
      rsiByDate.set(d, props.rsiData!.rsiValues[i] ?? null)
    })
  }
  const rsiLineData = allDates.map(d => rsiByDate.get(d) ?? null)
  const rsiSeriesName = hasRsi.value
    ? `RSI(${props.rsiData!.config.rsiPeriod})`
    : null

  // 统一的 tooltip：合并基金走势与板块主力行为信息
  const tooltipFormatter = buildTooltipFormatter({
    sectorByDate,
    rsiSeriesName,
    estimate: estimatePoint,
    costPrice,
    textColor,
  })

  // --- 基金走势序列（净值 + 均线 + 交易量柱），统一绑定到第 0 个网格 ---
  const fundSeries: any[] = [
    {
      name: '净值',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: navData,
      showSymbol: false,
      z: 3,
      // 净值线末端的当日估值延伸段：红涨绿跌虚线，末端标注「估值(涨跌幅)」，
      // 并在末端画一个同色空心圆点，让盘中估值点更醒目
      ...(estimatePoint
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { type: 'dashed', width: 2.5, color: estimateColor },
              label: {
                show: true,
                position: 'end',
                distance: 6,
                formatter: () => {
                  const change = estimateGrowthRate == null
                    ? ''
                    : ` (${estimateGrowthRate > 0
                      ? '+'
                      : ''}${estimateGrowthRate.toFixed(2)}%)`
                  return `${estimatePoint.nav.toFixed(4)}${change}`
                },
                color: estimateColor,
                fontSize: 11,
                fontWeight: 'bold',
              },
              data: [
                [
                  {
                    coord: [lastHistoryDate, fundByDate.get(lastHistoryDate)?.nav],
                  },
                  {
                    coord: [estimatePoint.date, estimatePoint.nav],
                  },
                ],
              ],
            },
          }
        : {}),
      markPoint: {
        symbolKeepAspect: true,
        data: [
          ...mapSignalsToMarkPoints(props.signals, '买入', isDark),
          ...mapSignalsToMarkPoints(props.signals, '卖出', isDark),
          ...mapTransactionsToMarkPoints(props.transactions, props.history),
          // 盘中估值末端空心圆点：只描边不填充，颜色与涨跌方向一致
          ...(estimatePoint
            ? [
                {
                  name: '盘中估值',
                  coord: [estimatePoint.date, estimatePoint.nav],
                  symbol: 'circle',
                  symbolSize: 12,
                  itemStyle: {
                    color: 'transparent',
                    borderColor: estimateColor,
                    borderWidth: 2,
                  },
                  label: { show: false },
                  tooltip: { show: false },
                },
              ]
            : []),
        ],
        tooltip: {
          formatter: (params: any) => {
            if (params.data && params.data.fullData) {
              const data = params.data.fullData
              return `<b>${data.signal}信号 (ID: ${data.id})</b><br/>日期: ${data.latestDate}<br/>净值: ${Number(data.latestClose).toFixed(4)}<br/>原因: ${data.reason}`
            }
            return params.name
          },
        },
        zlevel: 10,
      },
    },
    {
      name: 'MA5',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ma5Data,
      showSymbol: false,
      lineStyle: { type: 'dashed' },
      z: 3,
    },
    {
      name: 'MA10',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ma10Data,
      showSymbol: false,
      lineStyle: { type: 'dashed' },
      z: 3,
    },
    {
      name: 'MA20',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ma20Data,
      showSymbol: false,
      lineStyle: { type: 'dashed' },
      z: 3,
    },
    {
      name: 'MA120',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ma120Data,
      showSymbol: false,
      lineStyle: { type: 'dashed' },
      z: 3,
    },
    ...transactionBarSeries,
  ]

  // --- 无板块且无 RSI 数据：保持原有单图布局，行为与之前一致 ---
  if (!hasSector.value && !hasRsi.value) {
    return {
      title: {
        text: props.title,
        left: 'center',
        textStyle: { color: textColor },
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: tooltipFormatter,
      },
      // 默认 plain 图例在宽度不足时自动换行，避免滚动条挤压
      legend: {
        data: [
          '净值',
          'MA5',
          'MA10',
          'MA20',
          'MA120',
          '买入',
          '卖出',
          '转入',
          '转出',
          ...(hasPenetration.value
            ? [PENETRATION_SERIES_NAME]
            : []),
          ...(costPrice != null
            ? [COST_LINE_SERIES_NAME]
            : []),
        ],
        top: 40,
        textStyle: { color: textColor },
      },
      // 叠加占比线时主图右侧多一个 % 轴，放宽右侧留白避免标签被裁切
      grid: {
        top: 96,
        left: '10%',
        right: hasPenetration.value
          ? '17%'
          : '12%',
        bottom: '18%',
      },
      xAxis: {
        type: 'category',
        data: allDates,
        axisLabel: { color: textColor },
        axisLine: {
          lineStyle: { color: gridColor },
        },
      },
      yAxis: [
        {
          type: 'value',
          scale: true,
          axisLabel: {
            color: textColor,
            formatter: (val: number) => val.toFixed(3),
          },
          splitLine: {
            lineStyle: { color: gridColor },
          },
        },
        {
          type: 'value',
          scale: true,
          position: 'right',
          axisLabel: {
            color: textColor,
            formatter: (val: number) => formatCurrency(val, { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
          },
          splitLine: { show: false },
          axisLine: {
            lineStyle: { color: gridColor },
          },
        },
        ...(penetrationYAxis
          ? [penetrationYAxis]
          : []),
      ],
      dataZoom: [
        {
          type: 'inside',
          start: props.dataZoomStart,
          end: props.dataZoomEnd,
          zoomOnMouseWheel: false,
        },
        {
          type: 'slider',
          start: props.dataZoomStart,
          end: props.dataZoomEnd,
          top: 'auto',
          bottom: 10,
          height: 25,
        },
      ],
      series: [
        ...fundSeries,
        ...penetrationSeries,
        ...costSeries,
      ],
    } as EChartsOption
  }

  // --- 多子图布局：主图(净值)下方依次叠加 RSI / 板块主力强度 / 主力资金子图，共享时间轴 ---
  const subPanels: SubPanel[] = []
  if (hasRsi.value) {
    subPanels.push(buildRsiPanel({
      rsiData: props.rsiData!,
      rsiByDate,
      rsiLineData,
      gridColor,
      textColor,
    }))
  }
  if (hasSector.value) {
    subPanels.push(...buildSectorPanels({
      history: props.sectorHistory!,
      sectorByDate,
      allDates,
      gridColor,
      textColor,
    }))
  }

  const { grids, xAxes, yAxes, multiSeries, zoomXAxisIndexes, panelSeriesStart } = buildChartLayout({
    allDates,
    subPanels,
    fundSeries,
    gridColor,
    textColor,
    mainExtraYAxis: penetrationYAxis,
  })

  // 主力强度按正负染色：visualMap 仅作用于主力强度序列。
  // 使用 continuous + 以数据绝对值最大值为对称区间，使 0 落在颜色区间正中，实现正红/负绿。
  const strengthSeriesIndex = panelSeriesStart.get('strength') ?? -1
  const strengthMaxAbs = (props.sectorHistory?.mainStrength ?? [])
    .filter((v): v is number => v !== null && v !== undefined)
    .reduce((max, v) => Math.max(max, Math.abs(v)), 0) || 1

  const legendData = [
    '净值',
    'MA5',
    'MA10',
    'MA20',
    'MA120',
    '买入',
    '卖出',
    '转入',
    '转出',
  ]
  if (rsiSeriesName)
    legendData.push(rsiSeriesName)
  if (hasSector.value)
    legendData.push('主力强度', '主力资金', '主力暗盘', '散户资金')
  if (hasPenetration.value)
    legendData.push(PENETRATION_SERIES_NAME)
  if (costPrice != null)
    legendData.push(COST_LINE_SERIES_NAME)

  return {
    title: {
      text: props.title,
      left: 'center',
      textStyle: { color: textColor },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: tooltipFormatter,
    },
    // 默认 plain 图例在宽度不足时自动换行，避免滚动条挤压
    legend: {
      data: legendData,
      top: 40,
      textStyle: { color: textColor },
    },
    axisPointer: {
      link: [
        { xAxisIndex: 'all' },
      ],
    },
    ...(strengthSeriesIndex !== -1
      ? {
          visualMap: {
            show: false,
            type: 'continuous',
            seriesIndex: strengthSeriesIndex,
            min: -strengthMaxAbs,
            max: strengthMaxAbs,
            calculable: false,
            inRange: {
              color: [STRENGTH_COLOR_NEG, STRENGTH_COLOR_POS],
            },
          },
        }
      : {}),
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: zoomXAxisIndexes,
        start: props.dataZoomStart,
        end: props.dataZoomEnd,
        zoomOnMouseWheel: false,
      },
      {
        type: 'slider',
        xAxisIndex: zoomXAxisIndexes,
        start: props.dataZoomStart,
        end: props.dataZoomEnd,
        bottom: 8,
        height: 22,
      },
    ],
    series: [
      ...multiSeries,
      ...penetrationSeries,
      ...costSeries,
    ],
  } as EChartsOption
})

function handleChartClick(params: any) {
  if (params.componentType === 'markPoint' && params.data) {
    if (params.data.fullData) {
      emit('signal-click', params.data.fullData)
    }
    // 检查 transactionList
    else if (params.data.transactionList) {
      emit('transaction-click', params.data.transactionList)
    }
  }
}
</script>

<template>
  <VChartFull class="w-full" :class="chartHeightClass" :option="chartOption" autoresize @click="handleChartClick" />
</template>
