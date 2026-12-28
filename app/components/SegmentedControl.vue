<script setup lang="ts" generic="T extends string | number">
/**
 * 分段筛选控件：用于时间范围/状态等互斥切换。
 * 使用 aria-pressed 表达选中态（不是 tab 语义）。
 */
withDefaults(defineProps<{
  modelValue: T
  options: readonly { label: string, value: T, disabled?: boolean }[]
  ariaLabel?: string
}>(), {
  ariaLabel: undefined,
})

const emit = defineEmits<{
  'update:model-value': [value: T]
}>()
</script>

<template>
  <div role="group" :aria-label="ariaLabel" class="flex flex-wrap gap-1.5">
    <button
      v-for="opt in options"
      :key="String(opt.value)"
      type="button"
      class="text-xs px-3 py-1.5 rounded-md transition-colors focus-visible:outline-none disabled:op-40 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-primary/50"
      :class="modelValue === opt.value
        ? 'bg-primary text-white'
        : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'"
      :aria-pressed="modelValue === opt.value"
      :disabled="opt.disabled"
      @click="!opt.disabled && emit('update:model-value', opt.value)"
    >
      {{ opt.label }}
    </button>
  </div>
</template>
