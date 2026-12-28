<script setup lang="ts" generic="K extends string">
/**
 * 可排序表头：整格为 button（键盘可达），带 aria-sort 方向。
 * 替代原先 `<th @click>` 的写法。
 */
const props = withDefaults(defineProps<{
  sortKey: K
  label: string
  activeKey: K | null
  order: 'asc' | 'desc'
  align?: 'left' | 'right'
  title?: string
  widthClass?: string
}>(), {
  align: 'right',
  title: undefined,
  widthClass: '',
})

const emit = defineEmits<{
  sort: [key: K]
}>()

const ariaSort = computed<'ascending' | 'descending' | 'none'>(() => {
  if (props.activeKey !== props.sortKey)
    return 'none'
  return props.order === 'asc'
    ? 'ascending'
    : 'descending'
})
</script>

<template>
  <th
    scope="col"
    class="text-sm text-gray-600 font-semibold p-0 dark:text-gray-300"
    :class="[widthClass, align === 'right' ? 'text-right' : 'text-left']"
    :aria-sort="ariaSort"
    :title="title"
  >
    <button
      type="button"
      class="p-4 flex gap-1 w-full cursor-pointer select-none transition-colors items-center focus-visible:outline-none hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-inset dark:hover:bg-gray-700"
      :class="align === 'right' ? 'justify-end' : 'justify-start'"
      @click="emit('sort', sortKey)"
    >
      {{ label }}
      <span v-if="activeKey === sortKey" class="inline-block" aria-hidden="true">
        <div :class="order === 'asc' ? 'i-carbon-arrow-up' : 'i-carbon-arrow-down'" />
      </span>
    </button>
  </th>
</template>
