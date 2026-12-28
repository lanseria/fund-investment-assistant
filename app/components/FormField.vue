<script setup lang="ts">
/**
 * 表单字段：统一 label 关联、必填标记、提示与错误文案。
 * 使用方式: <FormField id="fund-code" label="基金代码" :error="..."><input id="fund-code" ... /></FormField>
 */
withDefaults(defineProps<{
  id: string
  label: string
  required?: boolean
  hint?: string
  error?: string | null
}>(), {
  required: false,
  hint: undefined,
  error: null,
})
</script>

<template>
  <div class="space-y-1">
    <label :for="id" class="text-sm font-medium block">
      {{ label }}
      <span v-if="required" class="text-red-500 ml-0.5" aria-hidden="true">*</span>
    </label>
    <slot />
    <p v-if="error" :id="`${id}-error`" class="text-xs text-red-500" role="alert">
      {{ error }}
    </p>
    <p v-else-if="hint" :id="`${id}-hint`" class="text-xs text-gray-500 dark:text-gray-400">
      {{ hint }}
    </p>
  </div>
</template>
