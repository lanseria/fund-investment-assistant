<script setup lang="ts">
import type { Holding } from '~/types/holding'
import { formatChange, formatCurrency, getChangeColorClass } from '~/utils/format'

/**
 * 持仓行"持有收益"悬浮明细。
 * 定位由父级通过 useFloatingPosition 计算后传入，本组件只负责展示。
 */
const props = defineProps<{
  holding: Holding
  visible: boolean
  position: Record<string, string>
}>()

// 昨日净值相对前一交易日的趋势 (红涨绿跌,持平灰)
const navTrend = computed(() => {
  const { yesterdayNav, prevNav } = props.holding
  if (prevNav === null || prevNav === undefined || yesterdayNav === undefined)
    return null
  if (yesterdayNav > prevNav)
    return { icon: 'i-carbon-arrow-up', class: 'text-red-500 dark:text-red-400', label: '上涨' }
  if (yesterdayNav < prevNav)
    return { icon: 'i-carbon-arrow-down', class: 'text-green-500 dark:text-green-400', label: '下跌' }
  return { icon: 'i-carbon-subtract', class: 'text-gray-400', label: '持平' }
})
</script>

<template>
  <!-- Teleport 至 body + fixed 定位: 表格外壳 overflow-x-auto 会裁切浮层 -->
  <Teleport to="body">
    <Transition name="profit-detail-fade">
      <div
        v-if="visible"
        class="text-xs text-gray-100 p-3 rounded-lg bg-gray-900/95 pointer-events-none whitespace-nowrap shadow-xl fixed z-overlay backdrop-blur-sm"
        :style="position"
      >
        <!-- 持有收益 -->
        <div class="flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">持有收益</span>
          <span class="font-semibold tabular-nums" :class="getChangeColorClass(holding.holdingProfitAmount)">
            {{ formatCurrency(holding.holdingProfitAmount) }}
          </span>
        </div>
        <div class="mt-1 flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">持有收益率</span>
          <span class="font-semibold tabular-nums" :class="getChangeColorClass(holding.holdingProfitRate)">
            {{ formatChange(holding.holdingProfitRate) }}
          </span>
        </div>

        <!-- 昨日数据 -->
        <div class="text-[10px] text-gray-500 mt-2 pt-2 border-t border-white/10">
          昨日数据 (基于已确认净值)
        </div>
        <div v-if="holding.yesterdayProfit !== null" class="mt-1 flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">昨日收益</span>
          <span class="tabular-nums" :class="getChangeColorClass(holding.yesterdayProfit)">
            {{ holding.yesterdayProfit > 0 ? '+' : '' }}{{ formatCurrency(holding.yesterdayProfit) }}
          </span>
        </div>
        <div v-if="holding.yesterdayChangeRate !== null" class="mt-1 flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">昨日涨幅</span>
          <span class="tabular-nums" :class="getChangeColorClass(holding.yesterdayChangeRate)">
            {{ formatChange(holding.yesterdayChangeRate) }}
          </span>
        </div>

        <!-- 净值 -->
        <div class="text-[10px] text-gray-500 mt-2 pt-2 border-t border-white/10">
          净值
        </div>
        <div class="mt-1 flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">昨日净值</span>
          <span class="tabular-nums">{{ holding.yesterdayNav }}</span>
        </div>
        <div v-if="holding.prevNav !== null" class="mt-1 flex gap-x-8 items-baseline justify-between">
          <span class="text-gray-400">前一交易日净值</span>
          <span class="flex gap-1 items-baseline tabular-nums">
            {{ holding.prevNav }}
            <span v-if="navTrend" class="text-[10px] inline-flex gap-0.5 items-center" :class="navTrend.class">
              <div :class="navTrend.icon" />
              {{ navTrend.label }}
            </span>
          </span>
        </div>

        <!-- 口径说明 -->
        <div class="text-[10px] text-gray-500 leading-relaxed mt-2 pt-2 border-t border-white/10">
          昨日收益 = 份额 × (最新确认净值 - 前一交易日净值)
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.profit-detail-fade-enter-active,
.profit-detail-fade-leave-active {
  transition: opacity 0.15s ease;
}

.profit-detail-fade-enter-from,
.profit-detail-fade-leave-to {
  opacity: 0;
}
</style>
