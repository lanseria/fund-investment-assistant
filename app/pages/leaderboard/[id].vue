<!-- app/pages/leaderboard/[id].vue -->
<script setup lang="ts">
import type { Holding, SortableKey } from '~/types/holding'
import { appName } from '~/constants'

const route = useRoute<'leaderboard-id'>()
const router = useRouter()
const userId = Number(route.params.id)

useHead({
  title: `用户持仓详情 - ${appName}`,
})

// --- 获取用户持仓详情 ---
const { data: userData, pending, error } = useAsyncData(
  `leaderboard-details-${userId}`,
  () => apiFetch<{ holdings: Holding[], summary: any }>(`/api/leaderboard/${userId}`),
)

// --- 排序逻辑 ---
const sortKey = ref<SortableKey | null>(null)
const sortOrder = ref<'asc' | 'desc'>('desc')

function handleSetSort(key: SortableKey) {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc'
      ? 'desc'
      : 'asc'
  }
  else {
    sortKey.value = key
    sortOrder.value = 'desc'
  }
}

const displayData = computed(() => {
  if (!userData.value?.holdings)
    return []
  const data = [...userData.value.holdings]

  if (sortKey.value) {
    data.sort((a, b) => {
      const valA = a[sortKey.value!] ?? -Infinity
      const valB = b[sortKey.value!] ?? -Infinity
      return sortOrder.value === 'asc'
        ? Number(valA) - Number(valB)
        : Number(valB) - Number(valA)
    })
  }
  return data
})

// --- 从"今日操作"卡片点击基金 → 定位到下方持仓列表并高亮 ---
const { locateFund } = useFundLocator()
</script>

<template>
  <div class="p-4 lg:p-8 sm:p-6">
    <!-- 头部区域 -->
    <header class="mb-6 flex gap-4 items-center">
      <button
        class="icon-btn p-2 rounded-full bg-white flex shadow-sm transition-colors items-center justify-center dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700"
        @click="router.back()"
      >
        <div i-carbon-arrow-left class="text-xl" />
      </button>
      <div>
        <h1 class="text-2xl font-bold sm:text-3xl">
          用户持仓详情
        </h1>
        <p class="text-sm text-gray-500 mt-1 dark:text-gray-400">
          查看该用户的公开持仓及操作记录 (ID: {{ userId }})
        </p>
      </div>
    </header>

    <!-- 加载与错误状态 -->
    <div v-if="pending" class="card flex h-64 items-center justify-center">
      <div i-carbon-circle-dash class="text-4xl text-primary animate-spin" />
    </div>

    <div v-else-if="error" class="text-red-500 py-20 text-center card">
      <div i-carbon-warning-alt class="text-5xl mx-auto mb-4" />
      <p>加载持仓详情失败: {{ error.message }}</p>
    </div>

    <!-- 统计栏与今日操作 -->
    <div v-else-if="userData" class="space-y-6">
      <PortfolioSummaryCard :summary="userData.summary" sse-status="CLOSED" />

      <TodayTransactionsCard :user-id="userId" @locate="locateFund" />

      <!-- 列表数据渲染 -->
      <HoldingList
        v-if="displayData.length > 0"
        :data="displayData"
        :sort-key="sortKey"
        :sort-order="sortOrder"
        :show-actions="false"
        :target-user-id="userId"
        @set-sort="handleSetSort"
      />

      <!-- 持仓空状态 -->
      <div v-else class="text-gray-400 py-20 text-center card">
        <div i-carbon-filter-remove class="text-5xl mx-auto mb-4 opacity-30" />
        <p>该用户暂无持仓数据</p>
      </div>
    </div>
  </div>
</template>
