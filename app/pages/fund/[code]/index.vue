<script setup lang="ts">
import type { Hs300PenetrationDailySeries, Hs300PenetrationResponse } from '~~/shared/hs300Penetration'
import type { EstimatePoint } from '~/types/chart'
import type { FundStockHoldingsSummary } from '~/types/holding'
import type { SectorCapitalHistoryResponse } from '~/types/sector'
import { format, isSameDay } from 'date-fns'
import TransactionDetailModal from '~/components/fund/TransactionDetailModal.vue'
import GenericStrategyChart from '~/components/strategy-charts/GenericStrategyChart.vue'
import PullbackStrategyPanel from '~/components/strategy/PullbackStrategyPanel.vue'
import { appName } from '~/constants'

const route = useRoute<'fund-code'>()
const code = route.params.code as string
const targetUserId = route.query.userId
  ? Number(route.query.userId)
  : null

const holdingStore = useHoldingStore()
const { holdings } = storeToRefs(holdingStore)

// 获取当前基金的 holding 数据
const currentHolding = computed(() => holdingStore.holdings.find(h => h.code === code))

// 基金详情：懒加载不阻塞路由切换，进入页面后后台请求
const { data: fundDetail, pending: fundDetailPending, error: fundDetailError, refresh: refreshDetail } = useAsyncData(
  `fund-detail-${code}-${targetUserId || 'me'}`,
  () => apiFetch<any>(`/api/fund/holdings/${code}/detail`, {
    params: targetUserId
      ? { userId: targetUserId }
      : undefined,
  }),
  {
    lazy: true,
    server: false,
    default: () => null,
  },
)

/**
 * 当日盘中估值点：官方净值未出时，「基础走势」图以虚线从最后净值点延伸到该估值点。
 * 优先取持仓列表(SSE 实时推送，从列表进入详情页时已在内存中，零等待)；
 * 直接打开详情页时用详情接口兜底。仅当日估值才延伸，避免凌晨把昨日估值误画成今日点。
 */
const latestEstimate = computed<EstimatePoint | undefined>(() => {
  // 两个来源可能一新一旧(列表常驻内存 / 详情刚请求)，取更新时间较新的那个，避免旧值挡住新值
  const candidates = [currentHolding.value, fundDetail.value].filter(
    (s): s is { todayEstimateNav: number, todayEstimateUpdateTime: string, percentageChange: number | null } =>
      s?.todayEstimateNav != null && s?.todayEstimateUpdateTime != null,
  )
  if (candidates.length === 0)
    return undefined

  const source = candidates.reduce((latest, current) =>
    new Date(current.todayEstimateUpdateTime) > new Date(latest.todayEstimateUpdateTime)
      ? current
      : latest,
  )

  const navNum = Number(source.todayEstimateNav)
  if (!Number.isFinite(navNum) || !isSameDay(source.todayEstimateUpdateTime, new Date()))
    return undefined

  const rate = source.percentageChange
  return {
    date: format(source.todayEstimateUpdateTime, 'yyyy-MM-dd'),
    nav: navNum,
    growthRate: rate == null
      ? null
      : Number(rate),
  }
})

// 板块主力行为回顾：仅当基金设置了项目板块时请求，懒加载不阻塞路由切换
const fundSector = computed(() => fundDetail.value?.sector ?? null)
const { data: sectorCapitalHistoryData } = useAsyncData(
  `sector-capital-history-${code}`,
  () => fundSector.value
    ? apiFetch<SectorCapitalHistoryResponse>(`/api/sectors/${fundSector.value}/history`, {
        params: { days: 90 },
      }).catch(() => null)
    : Promise.resolve(null),
  {
    lazy: true,
    server: false,
    watch: [fundSector],
    default: () => null,
  },
)

// 板块主力行为历史：仅当已绑定东财板块且有快照数据时，才合并到基础走势图中
const mergedSectorHistory = computed(() => {
  const d = sectorCapitalHistoryData.value
  if (d && d.bound && d.history.dates.length > 0)
    return d.history
  return undefined
})

// 重仓股面板数据源：详情接口(数据库季报持仓 + 行情快照,A股/港股均落库)
const stockHoldingsPanel = computed<FundStockHoldingsSummary | null>(() => {
  return fundDetail.value?.stockHoldings ?? null
})

// 沪深300基金占比日频序列：直接叠加进基础走势图（主图右侧 % 轴折线），与净值同图对比；
// 取数失败/无日频数据时静默降级为「不叠加」，不影响主图渲染。
// 用独立 key（按基金区分）避免与占比页共用 key 时的刷新语义耦合；服务端有 30 分钟缓存。
const { data: penetrationDaily } = useAsyncData<Hs300PenetrationDailySeries | null>(
  `fund-penetration-daily-${code}`,
  () => apiFetch<Hs300PenetrationResponse>('/api/market/hs300-penetration')
    .then(res => res.daily ?? null)
    .catch(() => null),
  {
    lazy: true,
    server: false,
    default: () => null,
  },
)

onMounted(async () => {
  // 如果直接通过链接进入，确保持仓数据加载以供后续"买入/卖出"模态框联调使用
  if (holdingStore.holdings.length === 0) {
    await holdingStore.fetchHoldings()
  }
})

// --- 策略信号详情模态框 ---
const isStrategyModalOpen = ref(false)
const selectedSignal = ref<Record<string, any> | null>(null)
function openSignalDetails(signal: Record<string, any>) {
  selectedSignal.value = signal
  isStrategyModalOpen.value = true
}

// --- 交易详情模态框（图表交易标注点点击） ---
const isTransactionModalOpen = ref(false)
const selectedTransactionList = ref<any[]>([])
function openTransactionDetails(txList: any[]) {
  selectedTransactionList.value = txList
  isTransactionModalOpen.value = true
}

// --- 买入/卖出/转换模态框 ---
const {
  isTradeModalOpen,
  isConvertModalOpen,
  isTradeSubmitting,
  isConvertSubmitting,
  tradeTarget,
  tradeType,
  availableShares,
  tradeTargetTransactions,
  openTradeModal,
  handleConvertSubmit,
  handleTradeSubmit,
} = useTradeModals()

// --- 定投计划模态框 (预填当前基金) ---
const isDcaModalOpen = ref(false)

// --- 策略图表数据（基础走势 / RSI / 区间涨跌 / dataZoom 区间筛选） ---
const {
  data,
  pending,
  error,
  refresh,
  rsiData,
  refreshRsi,
  activeFilter,
  dataZoomStart,
  dataZoomEnd,
  setDateRange,
  dateFilters,
  performance,
} = useFundStrategyData(code, targetUserId)

const { syncHistory: triggerSyncHistory, runStrategiesForFund } = holdingStore

const fundName = computed(() => {
  const holding = holdingStore.holdings.find(h => h.code === code)
  return holding
    ? holding.name
    : (fundDetail.value?.name || code)
})

/** 基础走势图标题：按已叠加的数据源动态拼接（板块主力行为 / 沪深300基金占比） */
const chartTitle = computed(() => {
  let title = `基金 ${fundName.value} - 基础走势`
  if (mergedSectorHistory.value && sectorCapitalHistoryData.value?.sectorName)
    title += ` · 板块「${sectorCapitalHistoryData.value.sectorName}」主力行为`
  if (penetrationDaily.value)
    title += ' · 沪深300基金占比'
  return title
})

useHead({
  title: () => `策略分析: ${fundName.value} (${code}) - ${appName}`,
})

const isSyncing = ref(false)
async function handleSyncHistory() {
  isSyncing.value = true
  try {
    await triggerSyncHistory(code)
    await refresh()
    await refreshRsi() // 历史数据同步后 RSI 指标需重新计算
    await refreshDetail() // 同步历史数据后，刷新详情面板
  }
  finally {
    isSyncing.value = false
  }
}

const isRunningStrategies = ref(false)
async function handleRunStrategies() {
  isRunningStrategies.value = true
  try {
    await runStrategiesForFund(code)
    await refresh()
    await refreshRsi() // 策略重跑后 RSI 图信号可能变化
  }
  finally {
    isRunningStrategies.value = false
  }
}
</script>

<template>
  <PageShell>
    <PageHeader
      title="基金详情"
      :description="fundName ? `${fundName} (${code})` : code"
      :back-to="targetUserId ? '/leaderboard' : '/'"
      :back-label="targetUserId ? '返回排行榜' : '返回持仓列表'"
    >
      <template #actions>
        <template v-if="!targetUserId">
          <button v-if="currentHolding" class="btn" @click="openTradeModal(currentHolding, 'buy')">
            <div i-carbon-add aria-hidden="true" />
            买入
          </button>
          <button v-if="currentHolding && currentHolding.shares! > 0" class="btn btn-secondary" @click="openTradeModal(currentHolding, 'sell')">
            <div i-carbon-subtract aria-hidden="true" />
            卖出
          </button>
          <button v-if="currentHolding && currentHolding.shares! > 0" class="btn btn-secondary" @click="openTradeModal(currentHolding, 'convert')">
            <div i-carbon-arrows-horizontal aria-hidden="true" />
            转换
          </button>
          <button class="btn btn-secondary" @click="isDcaModalOpen = true">
            <div i-carbon-repeat aria-hidden="true" />
            定投
          </button>
          <button class="btn btn-secondary" :disabled="isRunningStrategies" @click="handleRunStrategies">
            <div i-carbon-bot :class="{ 'animate-pulse': isRunningStrategies }" aria-hidden="true" />
            {{ isRunningStrategies ? '分析中...' : '执行策略分析' }}
          </button>
          <button class="btn btn-secondary" :disabled="isSyncing" @click="handleSyncHistory">
            <div i-carbon-update-now :class="{ 'animate-spin': isSyncing }" aria-hidden="true" />
            {{ isSyncing ? '同步中...' : '同步历史数据' }}
          </button>
        </template>
        <template v-else>
          <div class="text-sm text-blue-600 font-medium px-3 py-1.5 border border-blue-100 rounded-md bg-blue-50 flex gap-2 items-center dark:text-blue-300 dark:border-blue-800 dark:bg-blue-900/30">
            <div i-carbon-view aria-hidden="true" />
            正在查看他人持仓详情
          </div>
        </template>
      </template>
    </PageHeader>

    <!-- 基金详情总览：核心指标 / 我的持仓 -->
    <FundOverviewCard
      v-if="fundDetail"
      :detail="fundDetail"
      :holding="currentHolding"
    />
    <!-- 基金详情后台加载中/失败占位 -->
    <div v-else-if="fundDetailPending" class="mb-4 card flex h-100 items-center justify-center">
      <div i-carbon-circle-dash class="text-4xl text-primary animate-spin" />
    </div>
    <div v-else-if="fundDetailError" class="text-red-500 mb-4 py-20 text-center card">
      <div i-carbon-warning-alt class="text-5xl mx-auto mb-4" />
      <p>基金详情加载失败: {{ fundDetailError.message }}</p>
    </div>

    <!-- 区间涨跌幅：数据来自策略图表请求，点击切换图表区间(dataZoom) -->
    <FundRangePerformance
      :filters="dateFilters"
      :active-filter="activeFilter"
      :performance="performance"
      :performance-loading="pending"
      @select-range="setDateRange"
    />

    <div v-if="pending" class="card flex h-100 items-center justify-center">
      <div i-carbon-circle-dash class="text-4xl text-primary animate-spin" />
    </div>
    <div v-else-if="error" class="text-red-500 py-20 text-center card">
      <div i-carbon-warning-alt class="text-5xl mx-auto mb-4" />
      <p>加载失败: {{ error.message }}</p>
    </div>

    <div v-else-if="data" class="mb-4">
      <!-- 监听 transaction-click 事件；板块主力行为 / RSI 策略数据存在时合并为同一张图（RSI 子图位于主图下方） -->
      <GenericStrategyChart
        :history="data.base.history"
        :signals="data.base.signals"
        :transactions="(data.base as any).transactions"
        :title="chartTitle"
        :sector-history="mergedSectorHistory"
        :rsi-data="rsiData ?? undefined"
        :estimate="latestEstimate"
        :penetration-daily="penetrationDaily ?? undefined"
        :cost-price="currentHolding?.costPrice ?? null"
        :data-zoom-start="dataZoomStart"
        :data-zoom-end="dataZoomEnd"
        @signal-click="openSignalDetails"
        @transaction-click="openTransactionDetails"
      />
    </div>

    <div v-else class="text-gray-500 py-20 text-center card">
      <div i-carbon-search class="text-5xl mx-auto mb-4" />
      <p>没有找到该基金的历史数据。</p>
    </div>

    <!-- 回调买入法(强势基金/ETF 回调买入法的场外日线分批降级版): 仅场外基金展示 -->
    <PullbackStrategyPanel
      v-if="fundDetail?.fundType === 'open'"
      class="mb-4"
      :code="code"
      :target-user-id="targetUserId"
    />

    <!-- 重仓股持仓明细(数据库季报持仓 + 行情快照) -->
    <FundHoldingsPanel
      v-if="stockHoldingsPanel"
      :stock-holdings="stockHoldingsPanel"
    />

    <!-- 策略信号模态框 -->
    <Modal v-model="isStrategyModalOpen" :title="`策略信号详情 (ID: ${selectedSignal?.id})`">
      <StrategyDetailModal :signal="selectedSignal" />
    </Modal>

    <!-- 交易详情模态框: 支持列表展示 -->
    <TransactionDetailModal v-model="isTransactionModalOpen" :transactions="selectedTransactionList" />

    <!-- 交易模态框 -->
    <Modal v-if="tradeTarget" v-model="isTradeModalOpen" :title="tradeType === 'buy' ? '买入基金' : '卖出基金'">
      <TradeForm
        :fund-code="tradeTarget.code"
        :fund-name="tradeTarget.name"
        :type="tradeType"
        :current-shares="availableShares"
        :current-market-value="tradeTarget.todayEstimateAmount || tradeTarget.holdingAmount || 0"
        :recent-transactions="tradeTargetTransactions"
        :fees="tradeTarget.fees"
        :loading="isTradeSubmitting"
        @submit="handleTradeSubmit"
        @cancel="isTradeModalOpen = false"
      />
    </Modal>

    <!-- 转换模态框 -->
    <Modal v-if="tradeTarget" v-model="isConvertModalOpen" title="基金转换">
      <ConvertForm
        :from-code="tradeTarget.code"
        :from-name="tradeTarget.name"
        :current-shares="availableShares"
        :available-funds="holdings"
        :recent-transactions="tradeTargetTransactions"
        :loading="isConvertSubmitting"
        @submit="handleConvertSubmit"
        @cancel="isConvertModalOpen = false"
      />
    </Modal>

    <!-- 定投计划模态框 (预填当前基金) -->
    <Modal v-model="isDcaModalOpen" title="基金定投计划">
      <DcaPlanList :preset-fund-code="code" :preset-fund-name="fundName" />
    </Modal>
  </PageShell>
</template>
