<script setup lang="ts">
/**
 * 页面内容壳层：统一页面的最大宽度与四周留白。
 * default(常规列表/表单页) / wide(宽表格/多列图表页)。
 */
const props = withDefaults(defineProps<{
  width?: 'default' | 'wide'
}>(), {
  width: 'default',
})

const widthClass = computed(() => props.width === 'wide'
  ? 'max-w-7xl'
  : 'max-w-6xl')
</script>

<template>
  <div class="mx-auto p-4 w-full lg:p-8 sm:p-6" :class="widthClass">
    <slot />
  </div>
</template>
