<script setup lang="ts">
import { getErrorMessage } from '~/utils/api'

/**
 * 异步区块统一状态出口：加载中 / 加载失败(可重试) / 空态 / 正常内容。
 */
const props = withDefaults(defineProps<{
  pending?: boolean
  error?: unknown
  empty?: boolean
  emptyIcon?: string
  emptyMessage?: string
  emptyDescription?: string
  loadingText?: string
  errorTitle?: string
}>(), {
  pending: false,
  empty: false,
  emptyIcon: 'i-carbon-chart-line',
  emptyMessage: '暂无数据',
  emptyDescription: undefined,
  loadingText: '加载中...',
  errorTitle: '加载失败',
})

const emit = defineEmits<{
  retry: []
}>()

const errorMessage = computed(() => getErrorMessage(props.error, '请稍后重试'))
</script>

<template>
  <div
    v-if="pending"
    class="py-16 text-center card flex flex-col gap-3 items-center justify-center"
    role="status"
    aria-live="polite"
  >
    <div i-carbon-circle-dash class="text-3xl text-primary animate-spin" />
    <p class="text-sm text-gray-500 dark:text-gray-400">
      {{ loadingText }}
    </p>
  </div>

  <div
    v-else-if="error"
    class="py-16 text-center card flex flex-col gap-3 items-center justify-center"
    role="alert"
  >
    <div i-carbon-warning-alt class="text-4xl text-red-400" />
    <p class="font-medium">
      {{ errorTitle }}
    </p>
    <p class="text-sm text-gray-500 max-w-md dark:text-gray-400">
      {{ errorMessage }}
    </p>
    <button type="button" class="btn btn-secondary" @click="emit('retry')">
      <div i-carbon-renew aria-hidden="true" />
      重试
    </button>
  </div>

  <EmptyState
    v-else-if="empty"
    :icon="emptyIcon"
    :message="emptyMessage"
    :description="emptyDescription"
  >
    <slot name="empty-action" />
  </EmptyState>

  <slot v-else />
</template>
