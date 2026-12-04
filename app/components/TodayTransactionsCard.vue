<script setup lang="ts">
import { format } from 'date-fns'
import { formatCurrency } from '~/utils/format'

const props = defineProps<{
  userId: number
}>()

/** 点击基金名称时触发（父页面滚动定位到持仓列表中对应基金并高亮） */
const emit = defineEmits<{
  (e: 'locate', fundCode: string): void
}>()

const todayStr = format(new Date(), 'yyyy-MM-dd')

const { data, pending, error, refresh } = useAsyncData(
  `today-txs-${props.userId}-${todayStr}`,
  () => apiFetch<{ user: any, txs: any[] }>(`/api/transactions/daily/${todayStr}/${props.userId}`),
)

// --- 类型标签样式映射（与全站交易行统一）---
const ACTION_STYLES: Record<string, string> = {
  buy: 'text-red-600 bg-red-50 border-red-100 dark:text-red-400 dark:bg-red-900/20 dark:border-red-800',
  sell: 'text-green-600 bg-green-50 border-green-100 dark:text-green-400 dark:bg-green-900/20 dark:border-green-800',
  convert_in: 'text-purple-600 bg-purple-50 border-purple-100 dark:text-purple-400 dark:bg-purple-900/20 dark:border-purple-800',
  convert_out: 'text-blue-600 bg-blue-50 border-blue-100 dark:text-blue-400 dark:bg-blue-900/20 dark:border-blue-800',
}

const ACTION_LABELS: Record<string, string> = {
  buy: '买入',
  sell: '卖出',
  convert_in: '转入',
  convert_out: '转出',
}

function getActionStyle(type: string) {
  return ACTION_STYLES[type] || 'text-gray-600 bg-gray-50 border-gray-100'
}

function getActionLabel(type: string) {
  return ACTION_LABELS[type] || type
}

// --- 状态图标映射 ---
const STATUS_META: Record<string, { icon: string, cls: string, title: string }> = {
  draft: { icon: 'i-carbon-edit', cls: 'text-purple-500', title: 'AI 预操作（草稿）' },
  pending: { icon: 'i-carbon-hourglass', cls: 'text-yellow-500', title: '待确认' },
  failed: { icon: 'i-carbon-close-filled', cls: 'text-red-500', title: '失败' },
  confirmed: { icon: 'i-carbon-checkmark-filled', cls: 'text-green-500', title: '已确认' },
}

function getStatusMeta(status: string) {
  return STATUS_META[status] || { icon: 'i-carbon-checkmark-filled', cls: 'text-green-500', title: status }
}

/** 点击基金 → 通知父页面定位 */
function locate(tx: any) {
  if (tx.fundCode)
    emit('locate', tx.fundCode)
}

// 暴露 refresh 给父组件以便在交易后主动更新
defineExpose({ refresh })
</script>

<template>
  <div class="card overflow-hidden">
    <div class="px-6 py-4 border-b bg-gray-50 flex items-center justify-between dark:border-gray-700 dark:bg-gray-700/50">
      <h3 class="text-gray-800 font-bold dark:text-gray-200">
        今日操作 <span v-if="data" class="text-sm text-gray-500 font-normal">({{ data.txs.length }}笔)</span>
      </h3>
      <span class="text-xs text-gray-400 flex gap-1 items-center dark:text-gray-500">
        <div i-carbon-locate class="hidden sm:block" />
        <span class="hidden sm:inline">点击基金可定位持仓</span>
      </span>
    </div>

    <div v-if="pending" class="py-8 flex justify-center">
      <div class="i-carbon-circle-dash text-3xl text-primary animate-spin" />
    </div>

    <div v-else-if="error" class="text-red-500 py-8 text-center">
      加载失败: {{ error.message }}
    </div>

    <EmptyState
      v-else-if="data && data.txs.length === 0"
      icon="i-carbon-document-blank"
      message="今日暂无任何操作记录"
    />

    <div v-else-if="data" class="max-h-[350px] overflow-y-auto divide-y dark:divide-gray-700">
      <div
        v-for="tx in data.txs"
        :key="tx.id"
        class="group text-sm px-6 py-3 flex flex-wrap gap-x-3 gap-y-1 transition-colors items-center hover:bg-blue-50/40 sm:flex-nowrap dark:hover:bg-gray-700/30"
        :class="{ 'op-60 grayscale': tx.status === 'failed' }"
        :title="tx.note"
      >
        <!-- 类型标签 -->
        <span
          class="text-xs font-medium px-2 py-0.5 border rounded flex-shrink-0 whitespace-nowrap"
          :class="getActionStyle(tx.type)"
        >
          {{ getActionLabel(tx.type) }}
        </span>

        <!-- 基金名称/代码：点击定位 -->
        <button
          type="button"
          class="group/fund text-left flex flex-shrink gap-1.5 min-w-0 items-baseline"
          title="点击定位到持仓列表中的该基金"
          @click="locate(tx)"
        >
          <span class="text-gray-900 font-medium truncate transition-colors dark:text-gray-100 group-hover/fund:text-primary">
            {{ tx.fundName || '未知基金' }}
          </span>
          <span class="text-xs text-gray-400 font-mono flex-shrink-0 transition-colors dark:text-gray-500 group-hover/fund:text-primary">
            {{ tx.fundCode }}
          </span>
          <div class="i-carbon-locate text-primary opacity-0 flex-shrink-0 transition-opacity group-hover/fund:opacity-100" />
        </button>

        <!-- 备注（弹性占位，成交后不显示） -->
        <span
          v-if="tx.note && tx.status !== 'confirmed'"
          class="text-xs text-gray-400 flex-1 hidden truncate italic sm:block"
          :title="tx.note"
        >
          {{ tx.note }}
        </span>
        <span v-else class="flex-1 hidden sm:block" />

        <!-- 申报金额 / 份额 -->
        <span class="text-xs text-gray-500 font-mono flex-shrink-0 tabular-nums dark:text-gray-400">
          <template v-if="tx.orderAmount">¥{{ formatCurrency(tx.orderAmount) }}</template>
          <template v-else>{{ Number(tx.orderShares).toFixed(2) }} 份</template>
        </span>

        <!-- 时间 -->
        <span class="text-xs text-gray-400 font-mono flex-shrink-0 tabular-nums">
          {{ format(tx.createdAt, 'HH:mm') }}
        </span>

        <!-- 状态图标 -->
        <div
          class="text-center flex-shrink-0 w-4"
          :class="getStatusMeta(tx.status).cls"
          :title="getStatusMeta(tx.status).title"
        >
          <div :class="getStatusMeta(tx.status).icon" />
        </div>
      </div>
    </div>
  </div>
</template>
