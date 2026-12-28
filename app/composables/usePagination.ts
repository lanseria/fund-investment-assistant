import type { Ref } from 'vue'
import { computed, ref, watch } from 'vue'

/**
 * 前端分页：数据量小的管理列表先在前端分页，避免一次渲染过多行。
 * 过滤条件变化(传入的 items 变化)时自动回到第 1 页。
 */
export function usePagination<T>(items: Ref<T[]>, options: { pageSize?: number } = {}) {
  const pageSize = ref(options.pageSize ?? 10)
  const currentPage = ref(1)
  const total = computed(() => items.value.length)
  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
  const pagedItems = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value
    return items.value.slice(start, start + pageSize.value)
  })

  // 数据/筛选变化后回到第一页
  watch(items, () => {
    currentPage.value = 1
  })

  // 数据减少导致当前页越界时自动修正
  watch(totalPages, (pages) => {
    if (currentPage.value > pages)
      currentPage.value = pages
  })

  return {
    pageSize,
    currentPage,
    total,
    totalPages,
    pagedItems,
  }
}
