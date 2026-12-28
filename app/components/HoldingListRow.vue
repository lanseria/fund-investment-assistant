<script setup lang="ts">
import type { Holding, PendingTransaction } from '~/types/holding'
import { format, isSameDay } from 'date-fns'
import HoldingIdentityCell from '~/components/HoldingIdentityCell.vue'
import HoldingProfitTooltip from '~/components/HoldingProfitTooltip.vue'
import { formatChange, formatCurrency, getChangeColorClass } from '~/utils/format'

defineProps<{
  holding: Holding
  showActions: boolean
  targetUserId?: number
}>()

const emit = defineEmits<{
  (e: 'edit', holding: Holding): void
  (e: 'delete', holding: Holding): void
  (e: 'clear-position', holding: Holding): void
  (e: 'edit-sector', holding: Holding): void
  (e: 'trade', holding: Holding, type: 'buy' | 'sell' | 'convert'): void
  (e: 'delete-transaction', tx: PendingTransaction): void
  (e: 'show-strategy-tooltip', payload: { event: MouseEvent, fundCode: string, strategyKey: string }): void
  (e: 'hide-strategy-tooltip'): void
  (e: 'update-attention', code: string, level: number): void
}>()

// 持有收益悬浮明细定位 (Teleport 至 body + fixed)
const {
  visible: profitDetailVisible,
  style: profitDetailStyle,
  show: showProfitDetail,
  hide: hideProfitDetail,
} = useFloatingPosition({ width: 240, height: 260, align: 'right' })

// 首列子组件事件透传给父级列表
function handleUpdateAttention(code: string, level: number) {
  emit('update-attention', code, level)
}
function handleEditSector(holding: Holding) {
  emit('edit-sector', holding)
}
function handleDeleteTransaction(tx: PendingTransaction) {
  emit('delete-transaction', tx)
}
function handleShowStrategyTooltip(payload: { event: MouseEvent, fundCode: string, strategyKey: string }) {
  emit('show-strategy-tooltip', payload)
}
function handleHideStrategyTooltip() {
  emit('hide-strategy-tooltip')
}
</script>

<template>
  <tr
    class="border-b transition-colors dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-800/50"
    :class="holding.holdingAmount === null ? 'bg-slate-50/50 dark:bg-gray-900/30' : ''"
    :data-fund-code="holding.code"
  >
    <!-- 1. 基金名称与信号 -->
    <td
      class="font-semibold p-4 border-l-4 transition-colors"
      :class="[
        holding.attentionLevel >= 3 ? 'border-l-red-500'
        : holding.attentionLevel === 2 ? 'border-l-orange-400'
          : 'border-l-transparent',
      ]"
    >
      <HoldingIdentityCell
        :holding="holding"
        :target-user-id="targetUserId"
        @update-attention="handleUpdateAttention"
        @edit-sector="handleEditSector"
        @delete-transaction="handleDeleteTransaction"
        @show-strategy-tooltip="handleShowStrategyTooltip"
        @hide-strategy-tooltip="handleHideStrategyTooltip"
      />
    </td>

    <!-- 2. 持有市值 / 份额 -->
    <td class="font-mono p-4 text-right">
      <template v-if="holding.holdingAmount !== null">
        <div class="font-mono font-semibold tabular-nums">
          {{ formatCurrency(holding.holdingAmount) }}
        </div>
        <div class="text-xs text-gray-500 font-mono tabular-nums dark:text-gray-400">
          {{ holding.shares?.toFixed(4) }} 份
        </div>
        <div class="text-xs text-gray-500 font-mono tabular-nums dark:text-gray-400" title="持仓成本价">
          {{ holding.costPrice }}
        </div>
      </template>
      <template v-else>
        <span class="text-sm text-gray-400">仅关注</span>
      </template>
    </td>

    <!-- 3. 持有收益 / 收益率 (默认仅展示核心三项,悬浮查看全部明细与口径说明) -->
    <td class="font-mono p-4 text-right">
      <template v-if="holding.holdingProfitRate !== null">
        <div
          class="text-right inline-block cursor-help"
          @mouseenter="showProfitDetail"
          @mouseleave="hideProfitDetail"
        >
          <div class="font-semibold tabular-nums" :class="getChangeColorClass(holding.holdingProfitAmount)">
            {{ formatCurrency(holding.holdingProfitAmount) }}
          </div>
          <div class="text-xs tabular-nums" :class="getChangeColorClass(holding.holdingProfitRate)">
            {{ formatChange(holding.holdingProfitRate) }}
          </div>
          <div class="text-xs text-gray-500 tabular-nums dark:text-gray-400">
            {{ holding.yesterdayNav }}
          </div>
        </div>
      </template>
      <template v-else>
        <span class="text-gray-400">-</span>
      </template>
    </td>

    <!-- 4. 估算涨跌 / 收益 -->
    <td class="font-mono p-4 text-right" :class="getChangeColorClass(holding.percentageChange)">
      <div class="font-mono font-semibold tabular-nums">
        {{ holding.percentageChange !== null ? `${holding.percentageChange > 0 ? '+' : ''}${holding.percentageChange.toFixed(2)}%` : '-' }}
      </div>
      <div v-if="holding.todayEstimateAmount !== null && holding.holdingAmount !== null" class="text-xs font-mono tabular-nums">
        {{ formatCurrency(holding.todayEstimateAmount - holding.holdingAmount) }}
      </div>
      <div v-else class="text-xs font-mono tabular-nums">
        -
      </div>
      <div class="text-xs text-gray-500 font-mono tabular-nums dark:text-gray-400">
        {{ holding.todayEstimateNav !== null ? holding.todayEstimateNav : '-' }}
      </div>
    </td>

    <!-- 5. 更新时间 -->
    <td class="text-sm text-gray-500 font-mono p-4 text-right tabular-nums">
      <template v-if="holding.todayEstimateUpdateTime">
        <div>
          {{ format(holding.todayEstimateUpdateTime, 'HH:mm:ss') }}
        </div>
        <div
          class="text-10px"
          :class="!isSameDay(holding.todayEstimateUpdateTime, new Date()) ? 'text-orange-500 font-medium' : 'opacity-60'"
        >
          {{ format(holding.todayEstimateUpdateTime, 'yyyy-MM-dd') }}
        </div>
      </template>

      <template v-else>
        <span>-</span>
      </template>
    </td>

    <!-- 6. 操作 -->
    <td v-if="showActions" class="p-4 text-right align-middle">
      <div class="flex gap-x-3 items-center justify-end">
        <!-- 左列：交易操作 -->
        <div class="flex flex-col gap-y-1 items-center">
          <!-- 买入 -->
          <button class="text-red-500/80 icon-btn transition-transform hover:text-red-500" title="买入" :aria-label="`买入 ${holding.name}`" @click="emit('trade', holding, 'buy')">
            <div class="font-bold">
              买入
            </div>
          </button>
          <!-- 转换按钮 (仅当有持仓时显示) -->
          <button
            v-if="holding.holdingAmount !== null"
            class="text-blue-500/80 icon-btn transition-transform hover:text-blue-500"
            title="转换 (Switch)"
            :aria-label="`转换 ${holding.name}`"
            @click="emit('trade', holding, 'convert')"
          >
            <!-- 两个水平箭头图标 -->
            <div i-carbon-arrows-horizontal class="text-lg font-bold" />
          </button>
          <!-- 卖出 (仅持仓时显示) -->
          <button v-if="holding.holdingAmount !== null" class="text-green-500/80 icon-btn transition-transform hover:text-green-500" title="卖出" :aria-label="`卖出 ${holding.name}`" @click="emit('trade', holding, 'sell')">
            <div class="font-bold">
              卖出
            </div>
          </button>
        </div>

        <!-- 右列：管理操作 -->
        <div class="flex flex-col gap-y-2 items-center">
          <!-- 修改 -->
          <button class="icon-btn" title="修改" :aria-label="`修改 ${holding.name}`" @click="emit('edit', holding)">
            <div i-carbon-edit aria-hidden="true" />
          </button>

          <!-- 清仓 (仅持仓时显示) -->
          <button v-if="holding.holdingAmount !== null" class="icon-btn hover:text-orange-500" title="清仓 (转为仅关注)" :aria-label="`清仓 ${holding.name}`" @click="emit('clear-position', holding)">
            <div i-carbon-shopping-cart-clear aria-hidden="true" />
          </button>

          <!-- 删除 -->
          <button class="icon-btn hover:text-red-500" title="删除" :aria-label="`删除 ${holding.name}`" @click="emit('delete', holding)">
            <div i-carbon-trash-can aria-hidden="true" />
          </button>
        </div>
      </div>
    </td>
  </tr>

  <!-- 持有收益明细浮层 -->
  <HoldingProfitTooltip
    :holding="holding"
    :visible="profitDetailVisible"
    :position="profitDetailStyle"
  />
</template>
