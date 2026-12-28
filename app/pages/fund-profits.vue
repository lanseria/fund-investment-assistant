<script setup lang="ts">
import type { FundProfitRow, FundProfitsData } from '~/types/profit'
import StatCard from '~/components/StatCard.vue'
import { appName } from '~/constants'
import { formatChange, formatCurrency, getChangeColorClass } from '~/utils/format'

useHead({
  title: `基金收益总览 - ${appName}`,
})

const { data, pending, error, refresh } = useAsyncData<FundProfitsData>(
  'fund-profits',
  () => apiFetch('/api/user/fund-profits'),
)

// --- 排序/筛选（同步 URL query，刷新/分享可保留） ---
type SortKey = 'name' | 'holdingAmount' | 'dayProfit' | 'holdingProfitRate' | 'totalProfit' | 'lastTradeDate'

const route = useRoute()
const router = useRouter()

const statusFilter = ref<'all' | 'held' | 'sold'>(
  route.query.status === 'held' || route.query.status === 'sold'
    ? route.query.status
    : 'all',
)
const sortKey = ref<SortKey | null>((route.query.sort as SortKey) || 'holdingAmount')
const sortOrder = ref<'asc' | 'desc'>((route.query.order as 'asc' | 'desc') || 'desc')

function setStatus(status: 'all' | 'held' | 'sold') {
  statusFilter.value = status
  syncQuery()
}

function setSort(key: SortKey) {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc'
      ? 'desc'
      : 'asc'
  }
  else {
    sortKey.value = key
    sortOrder.value = 'desc'
  }
  syncQuery()
}

function syncQuery() {
  const query: Record<string, string> = {}
  if (statusFilter.value !== 'all')
    query.status = statusFilter.value
  if (sortKey.value) {
    query.sort = sortKey.value
    query.order = sortOrder.value
  }
  router.replace({ query })
}

/** 日收益展示值:盘中优先今日估算,否则用最近确认日收益 */
function dayProfitOf(row: FundProfitRow): number | null {
  return row.estimateProfit ?? row.dayProfit
}

function sortValue(row: FundProfitRow, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return row.name
    case 'lastTradeDate':
      return row.lastTradeDate ?? ''
    case 'dayProfit':
      return dayProfitOf(row) ?? -Infinity
    case 'holdingProfitRate':
      return row.holdingProfitRate ?? -Infinity
    case 'holdingAmount':
      return row.holdingAmount ?? -Infinity
    case 'totalProfit':
      return row.totalProfit
  }
}

const displayData = computed(() => {
  let rows = data.value?.funds ?? []
  if (statusFilter.value !== 'all')
    rows = rows.filter(r => r.status === statusFilter.value)

  if (!sortKey.value)
    return rows

  return rows.toSorted((a, b) => {
    const valA = sortValue(a, sortKey.value!)
    const valB = sortValue(b, sortKey.value!)
    const diff = typeof valA === 'string' || typeof valB === 'string'
      ? String(valA).localeCompare(String(valB))
      : Number(valA) - Number(valB)
    return sortOrder.value === 'asc'
      ? diff
      : -diff
  })
})

const statusFilters = [
  { label: '全部', value: 'all' },
  { label: '持有中', value: 'held' },
  { label: '已清仓', value: 'sold' },
] as const
</script>

<template>
  <PageShell>
    <PageHeader
      title="基金收益总览"
      back-to="/"
      back-label="返回持仓首页"
    />

    <AsyncState
      :pending="pending"
      :error="error"
      :empty="!data || data.funds.length === 0"
      empty-icon="i-carbon-chart-line"
      empty-message="暂无基金收益数据"
      empty-description="完成第一笔交易确认或导入持仓后，将在此展示所有基金的收益情况"
      @retry="refresh"
    >
      <div v-if="data" class="space-y-6">
        <!-- 1. 汇总指标 -->
        <div class="p-4 card gap-4 grid grid-cols-2 md:grid-cols-3">
          <StatCard
            label="涉及基金"
            :value="data.summary.fundCount"
            :hint="`持有中 ${data.summary.heldCount} · 已清仓 ${data.summary.soldCount}`"
          />
          <StatCard label="持有市值合计" :value="formatCurrency(data.summary.totalHoldingAmount)" />
          <StatCard label="累计收益合计" :value="formatCurrency(data.summary.totalProfit)" :colored="true" />
        </div>

        <!-- 2. 状态筛选 -->
        <SegmentedControl
          :model-value="statusFilter"
          :options="statusFilters"
          aria-label="基金状态筛选"
          @update:model-value="setStatus"
        />

        <!-- 3. 基金收益表（点击表头排序） -->
        <TableShell>
          <table class="text-left min-w-220 w-full table-fixed">
            <thead class="border-b bg-gray-50 dark:border-gray-700 dark:bg-gray-700/50">
              <tr>
                <SortableTh
                  sort-key="name"
                  label="基金名称"
                  :active-key="sortKey"
                  :order="sortOrder"
                  align="left"
                  width-class="w-60"
                  @sort="setSort"
                />
                <SortableTh
                  sort-key="holdingAmount"
                  label="持有金额"
                  :active-key="sortKey"
                  :order="sortOrder"
                  width-class="w-36"
                  title="份额 × 最新已确认净值"
                  @sort="setSort"
                />
                <SortableTh
                  sort-key="dayProfit"
                  label="日收益"
                  :active-key="sortKey"
                  :order="sortOrder"
                  width-class="w-32"
                  title="盘中为今日估算收益(标'估');净值确认后为最近确认日收益 = 份额 × (最新净值 - 前一净值)"
                  @sort="setSort"
                />
                <SortableTh
                  sort-key="holdingProfitRate"
                  label="持有收益 / 收益率"
                  :active-key="sortKey"
                  :order="sortOrder"
                  width-class="w-36"
                  title="持有收益 = 持有金额 - 持有成本;按收益率排序"
                  @sort="setSort"
                />
                <SortableTh
                  sort-key="totalProfit"
                  label="累计收益"
                  :active-key="sortKey"
                  :order="sortOrder"
                  width-class="w-32"
                  title="累计收益 = 持有收益 + 已落袋盈亏;已清仓基金即其历史全部落袋盈亏"
                  @sort="setSort"
                />
                <SortableTh
                  sort-key="lastTradeDate"
                  label="最近交易"
                  :active-key="sortKey"
                  :order="sortOrder"
                  width-class="w-28"
                  @sort="setSort"
                />
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="row in displayData"
                :key="row.code"
                class="border-b transition-colors dark:border-gray-700 last:border-b-0 hover:bg-gray-50 dark:hover:bg-gray-700/30"
              >
                <td class="p-4">
                  <NuxtLink :to="`/fund/${row.code}`" class="group flex flex-col">
                    <span class="flex gap-2 items-center">
                      <span class="font-medium group-hover:text-primary group-hover:underline">{{ row.name }}</span>
                      <span
                        v-if="row.status === 'sold'"
                        class="text-[10px] text-gray-500 px-1.5 py-0.5 rounded bg-gray-100 dark:text-gray-400 dark:bg-gray-700"
                      >已清仓</span>
                    </span>
                    <span class="text-xs text-gray-400">{{ row.code }}</span>
                  </NuxtLink>
                </td>

                <td class="text-sm font-mono p-4 text-right tabular-nums">
                  <template v-if="row.holdingAmount !== null">
                    <div>{{ formatCurrency(row.holdingAmount) }}</div>
                    <div class="text-xs text-gray-400 font-sans">
                      份额 {{ row.shares?.toFixed(2) }}
                    </div>
                  </template>
                  <span v-else class="text-gray-400">—</span>
                </td>

                <td class="text-sm font-mono p-4 text-right tabular-nums">
                  <template v-if="row.status === 'held' && dayProfitOf(row) !== null">
                    <div :class="getChangeColorClass(dayProfitOf(row))" class="font-semibold">
                      {{ formatCurrency(dayProfitOf(row)) }}
                      <span v-if="row.estimateProfit !== null" class="text-[10px] text-gray-400 font-sans">(估)</span>
                    </div>
                    <div class="text-xs text-gray-400 font-sans">
                      {{ row.dayProfitRate !== null ? formatChange(row.dayProfitRate) : '' }}
                    </div>
                  </template>
                  <span v-else class="text-gray-400">—</span>
                </td>

                <td class="text-sm font-mono p-4 text-right tabular-nums">
                  <template v-if="row.holdingProfit !== null">
                    <div :class="getChangeColorClass(row.holdingProfit)" class="font-semibold">
                      {{ formatCurrency(row.holdingProfit) }}
                    </div>
                    <div class="text-xs text-gray-400 font-sans">
                      {{ formatChange(row.holdingProfitRate) }}
                    </div>
                  </template>
                  <span v-else class="text-gray-400">—</span>
                </td>

                <td class="text-sm font-mono font-semibold p-4 text-right tabular-nums" :class="getChangeColorClass(row.totalProfit)">
                  {{ formatCurrency(row.totalProfit) }}
                </td>

                <td class="text-sm text-gray-500 p-4 text-right dark:text-gray-400">
                  {{ row.lastTradeDate ?? '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </TableShell>

        <!-- 口径说明 -->
        <p class="text-xs text-gray-400 leading-5">
          口径说明：持有金额、持有收益按最新已确认净值计算；日收益盘中为今日估算值（标"估"），净值确认后为最近确认日收益；累计收益 = 持有收益 + 已落袋盈亏，已清仓基金即其历史全部落袋盈亏。部分历史份额（如手工导入、直接清仓）无对应交易记录，落袋盈亏按当前成本价近似。
        </p>
      </div>
    </AsyncState>
  </PageShell>
</template>
