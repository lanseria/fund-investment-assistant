<script setup lang="ts">
defineProps<{
  isRefreshing: boolean
  isDataLoading: boolean
  isHeldOnly: boolean
  hasActiveFilters: boolean
  activeFilterCount: number
}>()

const emit = defineEmits([
  'refresh-server-user', // 同步我的基金估值 (User Scope,后端执行)
  'refresh-data',
  'toggle-held',
  'open-filter', // 打开基金筛选对话框
  'import',
  'export',
  'copy-info',
  'add-fund',
])
</script>

<template>
  <PageHeader
    title="我的持仓"
    description="概览您的基金投资组合"
  >
    <template #actions>
      <!-- 同步估值按钮 -->
      <button
        class="icon-btn"
        :disabled="isRefreshing"
        title="同步我的基金估值 (后端执行)"
        aria-label="同步我的基金估值"
        @click="emit('refresh-server-user')"
      >
        <div i-carbon-update-now :class="{ 'animate-spin': isRefreshing }" aria-hidden="true" />
      </button>

      <button class="icon-btn" title="刷新列表数据" aria-label="刷新列表数据" :disabled="isDataLoading" @click="emit('refresh-data')">
        <div i-carbon-renew :class="{ 'animate-spin': isDataLoading }" aria-hidden="true" />
      </button>
      <button
        class="icon-btn"
        :class="{ 'text-primary': isHeldOnly }"
        :title="isHeldOnly ? '显示全部' : '仅显示持仓'"
        :aria-label="isHeldOnly ? '显示全部基金' : '仅显示持仓基金'"
        :aria-pressed="isHeldOnly"
        @click="emit('toggle-held')"
      >
        <div i-carbon-wallet aria-hidden="true" />
      </button>
      <!-- 策略信号筛选 -->
      <button
        class="icon-btn relative"
        :class="{ 'text-primary': hasActiveFilters }"
        title="筛选基金（主力行为 / RSI）"
        aria-label="筛选基金"
        @click="emit('open-filter')"
      >
        <div i-carbon-filter aria-hidden="true" />
        <span
          v-if="activeFilterCount > 0"
          class="text-[10px] text-white leading-4 font-bold px-1 text-center rounded-full bg-primary h-4 min-w-4 absolute -right-1 -top-1"
        >{{ activeFilterCount }}</span>
      </button>
      <button class="icon-btn" title="导入数据" aria-label="导入数据" @click="emit('import')">
        <div i-carbon-upload aria-hidden="true" />
      </button>
      <button class="icon-btn" title="导出数据" aria-label="导出数据" @click="emit('export')">
        <div i-carbon-download aria-hidden="true" />
      </button>
      <button class="icon-btn" title="复制持仓信息" aria-label="复制持仓信息" @click="emit('copy-info')">
        <div i-carbon-copy aria-hidden="true" />
      </button>
      <!-- 预留扩展位：页面级图标按钮（如定时任务说明） -->
      <slot name="actions" />
      <button class="btn" @click="emit('add-fund')">
        <div i-carbon-add aria-hidden="true" />
        添加基金
      </button>
    </template>
  </PageHeader>
</template>
