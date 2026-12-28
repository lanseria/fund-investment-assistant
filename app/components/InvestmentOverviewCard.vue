<script setup lang="ts">
import type { HoldingSummary } from '~/types/holding'
import StatCard from '~/components/StatCard.vue'
import { formatCurrency } from '~/utils/format'

/**
 * 投资概览卡片：账户总览与个人信息页共用的指标总览。
 * 口径：总资产 = 可用现金 + 预估持仓市值；今日预估盈亏为当日估算口径；
 * 累计亏损 = 历史亏损 + 当前持仓亏损(按持仓"持有收益"合计)。
 */
withDefaults(defineProps<{
  summary: HoldingSummary | null
  availableCash?: string | number | null
  isRefreshing?: boolean
}>(), {
  availableCash: undefined,
  isRefreshing: false,
})
</script>

<template>
  <div class="p-4 border rounded-lg bg-white dark:border-gray-700 dark:bg-gray-800">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-sm text-gray-500 font-semibold dark:text-gray-400">
        投资概览
      </h2>
      <span
        v-if="summary"
        class="text-xs text-gray-400"
        :class="{ 'animate-pulse': isRefreshing }"
      >
        {{ isRefreshing ? '同步中...' : '基于最新持仓估算' }}
      </span>
    </div>

    <div v-if="summary" class="gap-4 grid grid-cols-2 md:grid-cols-5">
      <StatCard
        label="总资产"
        :value="formatCurrency(summary.totalAssets)"
        hint="现金 + 持仓市值"
      />
      <StatCard
        label="持仓市值"
        :value="formatCurrency(summary.totalEstimateAmount)"
        :hint="`持仓 ${summary.count} 只`"
      />
      <StatCard
        label="今日预估盈亏"
        :value="formatCurrency(summary.totalProfitLoss)"
        :colored="true"
        :hint="`${summary.totalPercentageChange > 0 ? '+' : ''}${summary.totalPercentageChange.toFixed(2)}%`"
      />
      <StatCard
        label="累计亏损"
        :value="formatCurrency(summary.cumulativeLoss)"
        :hint="`历史 ${formatCurrency(summary.historicalLoss)} + 当前持仓 ${formatCurrency(summary.currentLoss)}`"
      />
      <StatCard
        label="可用现金"
        :value="formatCurrency(availableCash)"
      />
    </div>

    <EmptyState
      v-else
      icon="i-carbon-chart-bar"
      message="暂无持仓数据"
      description="添加基金后将在此展示投资概览"
    >
      <slot name="empty-action" />
    </EmptyState>
  </div>
</template>
