<script setup lang="ts">
/**
 * 页面页头：统一标题、说明、返回入口与右侧操作区。
 * 每页只应有一个 h1；返回入口统一为带 aria-label 的图标链接。
 */
withDefaults(defineProps<{
  title: string
  description?: string
  backTo?: string
  backLabel?: string
}>(), {
  backLabel: '返回',
})
</script>

<template>
  <header class="mb-6 flex flex-col gap-4 items-start justify-between sm:flex-row sm:items-center">
    <div class="flex gap-2 items-start">
      <NuxtLink
        v-if="backTo"
        :to="backTo"
        class="p-2 icon-btn rounded-full transition-colors hover:bg-gray-200 dark:hover:bg-gray-700"
        :aria-label="backLabel"
        :title="backLabel"
      >
        <div i-carbon-arrow-left class="text-xl" />
      </NuxtLink>
      <div>
        <h1 class="text-2xl font-bold sm:text-3xl">
          {{ title }}
        </h1>
        <p v-if="description" class="text-gray-500 mt-1 dark:text-gray-400">
          {{ description }}
        </p>
      </div>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap gap-2 items-center">
      <slot name="actions" />
    </div>
  </header>
</template>
