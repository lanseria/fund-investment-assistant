<script setup lang="ts">
import type { Holding, SortableKey } from '~/types/holding'
import BaseStrategyTooltip from '~/components/BaseStrategyTooltip.vue'
import StrategyChartTooltip from '~/components/StrategyChartTooltip.vue'
import HoldingListRow from './HoldingListRow.vue'
import SectorEditModal from './SectorEditModal.vue'

const props = withDefaults(defineProps<{
  data: Holding[]
  sortKey: SortableKey | null
  sortOrder: 'asc' | 'desc'
  showActions?: boolean
  targetUserId?: number
}>(), {
  showActions: true,
})

const emit = defineEmits([
  'edit',
  'delete',
  'set-sort',
  'clear-position',
  'trade',
  'delete-transaction',
  'update-attention',
])

function setSort(key: SortableKey) {
  emit('set-sort', key)
}

// --- 板块编辑弹窗逻辑 ---
const sectorEditModal = ref(false)
const editingFund = ref<{ code: string, name: string, sector: string | null } | null>(null)

function handleEditSector(holding: Holding) {
  editingFund.value = {
    code: holding.code,
    name: holding.name,
    sector: holding.sector,
  }
  sectorEditModal.value = true
}

function handleSectorEditSuccess(result: { code: string, newSector: string | null }) {
  // 更新本地数据
  const fund = props.data.find(h => h.code === result.code)
  if (fund) {
    fund.sector = result.newSector
  }
  sectorEditModal.value = false
  editingFund.value = null
}

// --- Tooltip 逻辑 ---
const { style: tooltipStyle, show: showTooltipPosition, hide: hideTooltipPosition } = useFloatingPosition({
  width: 270,
  height: 180,
  align: 'left',
})
const hoveredFundCode = ref<string | null>(null)
const hoveredStrategyKey = ref<string | null>(null)

// 接收子组件传来的显示 Tooltip 请求
function handleShowTooltip({ event, fundCode, strategyKey }: { event: MouseEvent, fundCode: string, strategyKey: string }) {
  hoveredFundCode.value = fundCode
  hoveredStrategyKey.value = strategyKey
  showTooltipPosition(event)
}

function handleHideTooltip() {
  hoveredFundCode.value = null
  hoveredStrategyKey.value = null
  hideTooltipPosition()
}
</script>

<template>
  <TableShell>
    <table class="text-left w-full table-fixed">
      <thead class="border-b bg-gray-50 dark:border-gray-700 dark:bg-gray-700/50">
        <tr>
          <th class="text-sm text-gray-600 font-semibold p-4 w-340px dark:text-gray-300">
            基金名称 / 策略信号
          </th>

          <SortableTh
            sort-key="holdingAmount"
            label="持有市值 / 份额"
            :active-key="sortKey"
            :order="sortOrder"
            width-class="w-36"
            @sort="setSort"
          />

          <SortableTh
            sort-key="holdingProfitRate"
            label="持有收益 / 收益率"
            :active-key="sortKey"
            :order="sortOrder"
            width-class="w-48"
            title="悬浮单元格查看全部明细:昨日收益/涨幅、昨日/前一交易日净值"
            @sort="setSort"
          />

          <SortableTh
            sort-key="percentageChange"
            label="估算涨跌 / 收益"
            :active-key="sortKey"
            :order="sortOrder"
            width-class="w-36"
            @sort="setSort"
          />

          <th class="text-sm text-gray-600 font-semibold p-4 text-right w-28 dark:text-gray-300">
            更新时间
          </th>
          <th v-if="showActions" class="text-sm text-gray-600 font-semibold p-4 text-right w-22 dark:text-gray-300">
            操作
          </th>
        </tr>
      </thead>

      <tbody>
        <HoldingListRow
          v-for="h in data"
          :key="h.code"
          :holding="h"
          :show-actions="showActions"
          :target-user-id="targetUserId"
          @edit="emit('edit', $event)"
          @delete="emit('delete', $event)"
          @clear-position="emit('clear-position', $event)"
          @edit-sector="handleEditSector"
          @trade="(h, type) => emit('trade', h, type)"
          @delete-transaction="emit('delete-transaction', $event)"
          @show-strategy-tooltip="handleShowTooltip"
          @hide-strategy-tooltip="handleHideTooltip"
          @update-attention="(code, level) => emit('update-attention', code, level)"
        />
      </tbody>
    </table>
  </TableShell>

  <!-- 策略/主力行为浮层 -->
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="hoveredFundCode && hoveredStrategyKey"
        class="pointer-events-none transition-opacity fixed z-overlay"
        :style="tooltipStyle"
      >
        <BaseStrategyTooltip v-if="hoveredStrategyKey === 'base'" :fund-code="hoveredFundCode" :target-user-id="targetUserId" />
        <StrategyChartTooltip v-else :fund-code="hoveredFundCode" :strategy-key="hoveredStrategyKey" :target-user-id="targetUserId" />
      </div>
    </Transition>
  </Teleport>

  <!-- 板块编辑弹窗 -->
  <Modal v-model="sectorEditModal" title="编辑板块">
    <SectorEditModal
      v-if="editingFund"
      :fund-code="editingFund.code"
      :fund-name="editingFund.name"
      :current-sector="editingFund.sector"
      @success="handleSectorEditSuccess"
      @cancel="sectorEditModal = false"
    />
  </Modal>
</template>
