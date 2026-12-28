<script setup lang="ts">
/**
 * 分页条：显示总数/页码，提供上一页/下一页。
 * 用 v-model:current-page 绑定页码。
 */
const props = defineProps<{
  currentPage: number
  totalPages: number
  total: number
}>()

const emit = defineEmits<{
  'update:current-page': [page: number]
}>()

function goTo(page: number) {
  const target = Math.min(Math.max(1, page), Math.max(1, props.totalPages))
  if (target !== props.currentPage)
    emit('update:current-page', target)
}
</script>

<template>
  <div v-if="total > 0" class="text-sm mt-4 flex flex-wrap gap-3 items-center justify-between">
    <span class="text-gray-500 dark:text-gray-400" aria-live="polite">
      共 {{ total }} 条 · 第 {{ currentPage }} / {{ totalPages }} 页
    </span>
    <div class="flex gap-2 items-center">
      <button
        type="button"
        class="btn-sm btn btn-secondary"
        :disabled="currentPage <= 1"
        aria-label="上一页"
        @click="goTo(currentPage - 1)"
      >
        上一页
      </button>
      <button
        type="button"
        class="btn-sm btn btn-secondary"
        :disabled="currentPage >= totalPages"
        aria-label="下一页"
        @click="goTo(currentPage + 1)"
      >
        下一页
      </button>
    </div>
  </div>
</template>
