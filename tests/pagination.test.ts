import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { usePagination } from '../app/composables/usePagination'

describe('usePagination', () => {
  it('按页切片并返回总页数', () => {
    const items = ref(Array.from({ length: 25 }, (_, i) => i + 1))
    const { currentPage, total, totalPages, pagedItems } = usePagination(items, { pageSize: 10 })
    expect(total.value).toBe(25)
    expect(totalPages.value).toBe(3)
    expect(pagedItems.value).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    currentPage.value = 2
    expect(pagedItems.value).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    currentPage.value = 3
    expect(pagedItems.value).toEqual([21, 22, 23, 24, 25])
  })

  it('数据变化后回到第一页，数据减少时页码不越界', async () => {
    const items = ref([1, 2, 3, 4, 5])
    const { currentPage, totalPages, pagedItems } = usePagination(items, { pageSize: 2 })
    currentPage.value = 3
    expect(pagedItems.value).toEqual([5])
    items.value = [1, 2, 3]
    await nextTick()
    expect(currentPage.value).toBe(1)
    expect(totalPages.value).toBe(2)
    expect(pagedItems.value).toEqual([1, 2])
  })
})
