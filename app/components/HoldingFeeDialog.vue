<script setup lang="ts">
import type { Holding } from '~/types/holding'

/**
 * 基金费率详情对话框：赎回费阶梯、持有期状态与其它费用。
 * 从 HoldingListRow 拆出，独立管理费率计算与展示。
 */
const props = defineProps<{
  holding: Holding
}>()

const open = defineModel<boolean>({ default: false })

const {
  redemptionFeeTags,
  lastBuyStatus,
  dialogHoldingStatusClass,
} = useRedemptionFees(toRef(props, 'holding'))
</script>

<template>
  <Modal v-model="open" :title="`费率详情 · ${holding.name}`">
    <div v-if="holding.fees" class="space-y-4">
      <!-- 基金标识 -->
      <div class="text-xs text-gray-500 font-mono dark:text-gray-400">
        {{ holding.code }}
      </div>

      <!-- 持有期状态提示 (按当前适用费率着色) -->
      <div
        v-if="holding.holdingAmount !== null && holding.recentTransactions?.some(t => t.type === 'buy' || t.type === 'convert_in')"
        class="text-xs px-3 py-2 border rounded flex gap-2 items-center"
        :class="dialogHoldingStatusClass"
      >
        <div :class="lastBuyStatus.isSafe ? 'i-carbon-shield-check' : 'i-carbon-warning-alt'" />
        <span>
          最近买入于 <span class="font-mono font-semibold">{{ lastBuyStatus.date }}</span>,
          已持有 <span class="font-bold">{{ lastBuyStatus.days }}</span> 天,
          当前适用赎回费率 <span class="font-bold font-mono">{{ lastBuyStatus.rate || '未知' }}</span>。
        </span>
      </div>

      <!-- 赎回费阶梯表 -->
      <div v-if="redemptionFeeTags && redemptionFeeTags.length">
        <div class="text-sm font-semibold mb-2">
          赎回费阶梯
        </div>
        <div class="flex flex-col gap-1.5">
          <div
            v-for="(tag, i) in redemptionFeeTags"
            :key="i"
            class="text-xs font-mono px-3 py-1.5 border rounded flex items-center justify-between tabular-nums"
            :class="tag.colorClass"
          >
            <span>{{ tag.holdingPeriod }}</span>
            <span class="font-bold">{{ tag.rate }}</span>
          </div>
        </div>
      </div>

      <!-- 其他费用 -->
      <div class="text-xs flex flex-wrap gap-x-6 gap-y-2">
        <div v-if="holding.fees.purchaseFee">
          <span class="text-gray-500 dark:text-gray-400">申购费</span>
          <span class="font-mono font-semibold ml-1.5">{{ holding.fees.purchaseFee }}</span>
        </div>
        <div v-if="holding.fees.managementFee">
          <span class="text-gray-500 dark:text-gray-400">管理费</span>
          <span class="font-mono font-semibold ml-1.5">{{ holding.fees.managementFee }}</span>
        </div>
        <div v-if="holding.fees.custodyFee">
          <span class="text-gray-500 dark:text-gray-400">托管费</span>
          <span class="font-mono font-semibold ml-1.5">{{ holding.fees.custodyFee }}</span>
        </div>
      </div>

      <!-- 原始费率说明文本 -->
      <details v-if="holding.fees.rawText" class="text-xs text-gray-500 dark:text-gray-400">
        <summary class="cursor-pointer select-none">
          原始费率说明
        </summary>
        <pre class="font-mono mt-2 p-2 rounded bg-gray-50 whitespace-pre-wrap dark:bg-gray-900/50">{{ holding.fees.rawText }}</pre>
      </details>
    </div>
    <div v-else class="text-sm text-gray-400 py-4 text-center">
      暂无费率信息
    </div>
  </Modal>
</template>
