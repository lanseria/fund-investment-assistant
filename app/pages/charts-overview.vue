<script setup lang="ts">
import { appName } from '~/constants'
import { dateFilterOptions } from '~/constants/chart'

useHead({
  title: `策略视图 - ${appName}`,
})

const holdingStore = useHoldingStore()
const fundList = computed(() => holdingStore.holdings)

const strategySelectOptions = [
  { value: '', label: '基础走势' },
  { value: 'rsi', label: 'RSI 策略' },
]

const selectedStrategy = ref('')
const activeDateFilter = ref('3m')

const { data: chartData, pending, error, refresh } = useAsyncData(
  'charts-overview-data-full',
  async () => {
    if (fundList.value.length === 0)
      return []

    const promises = fundList.value.map(async (fund) => {
      let chartApiData
      try {
        if (selectedStrategy.value === 'rsi') {
          chartApiData = await apiFetch(`/api/charts/rsi/${fund.code}`)
        }
        else {
          chartApiData = await apiFetch(`/api/fund/holdings/${fund.code}/history`, {
            params: {
              strategy: selectedStrategy.value || undefined,
              ma: [5, 10, 20, 120],
            },
          })
        }
        // 返回更完整的基金信息
        return {
          code: fund.code,
          name: fund.name,
          sector: fund.sector,
          attentionLevel: fund.attentionLevel || 1,
          strategy: selectedStrategy.value,
          data: chartApiData,
          holdingAmount: fund.holdingAmount,
          percentageChange: fund.percentageChange,
          // 计算今日预估盈亏
          todayEstimateProfitLoss: (fund.todayEstimateAmount !== null && fund.holdingAmount !== null)
            ? fund.todayEstimateAmount - fund.holdingAmount
            : null,
        }
      }
      catch (e) {
        console.error(`加载基金 ${fund.code} 的图表数据失败:`, e)
        return null
      }
    })

    const results = await Promise.all(promises)
    return results.filter(Boolean)
  },
  {
    watch: [selectedStrategy],
  },
)

onMounted(async () => {
  if (holdingStore.holdings.length === 0) {
    await holdingStore.fetchHoldings()
    await refresh()
  }
})

async function handleUpdateAttention(code: string, newLevel: number) {
  // 1. 乐观更新：解决 useAsyncData shallowRef 导致的深层修改不触发视图更新问题
  if (chartData.value) {
    const newData = [...chartData.value]
    const index = newData.findIndex(f => f?.code === code)
    if (index !== -1 && newData[index]) {
      // 创建一个新对象并替换，触发视图重新渲染
      newData[index] = { ...newData[index]!, attentionLevel: newLevel }
      chartData.value = newData
    }
  }

  // 2. 发起 API 请求更新后端和全局 Store
  try {
    await holdingStore.updateHolding(code, { attentionLevel: newLevel })
  }
  catch (error) {
    console.error('更新关注度失败:', error)
    // 失败则回滚视图状态
    await refresh()
  }
}
</script>

<template>
  <PageShell width="wide">
    <PageHeader
      title="策略视图"
      description="在统一的策略和时间维度下，对比所有基金的走势。"
    />

    <div class="mb-8 p-4 card flex flex-wrap gap-4 items-center justify-start">
      <div class="flex gap-2 items-center">
        <label for="strategy-select" class="text-sm font-medium mr-2">策略选择:</label>
        <CustomSelect
          id="strategy-select"
          v-model="selectedStrategy"
          :options="strategySelectOptions"
          class="w-48"
        />
      </div>
      <div class="flex flex-grow flex-wrap gap-2 items-center">
        <span class="text-sm font-medium">时间范围:</span>
        <SegmentedControl
          v-model="activeDateFilter"
          :options="dateFilterOptions"
          aria-label="时间范围"
        />
      </div>
    </div>

    <AsyncState
      :pending="pending"
      :error="error"
      :empty="!chartData || chartData.length === 0"
      loading-text="正在加载图表..."
      empty-icon="i-carbon-search"
      empty-message="暂无持仓基金或无法加载图表数据"
      @retry="refresh"
    >
      <!-- 更新网格布局以实现更好的响应式 -->
      <div class="gap-4 grid grid-cols-1 lg:grid-cols-3 md:grid-cols-2 xl:grid-cols-4">
        <OverviewChartCard
          v-for="fundData in chartData"
          :key="fundData!.code"
          :fund="fundData!"
          :active-date-filter="activeDateFilter"
          @update-attention="handleUpdateAttention"
        />
      </div>
    </AsyncState>
  </PageShell>
</template>
