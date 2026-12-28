<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import { useId } from 'vue'

interface SelectOption {
  value: string | number | null
  label: string
}

const props = withDefaults(defineProps<{
  modelValue: string | number | null
  options: SelectOption[]
  placeholder?: string
  /** 触发按钮的 id，供外部 <label for> 关联 */
  id?: string
  ariaLabel?: string
}>(), {
  placeholder: '请选择',
  id: undefined,
  ariaLabel: undefined,
})

const emit = defineEmits(['update:modelValue'])

const value = useVModel(props, 'modelValue', emit)
const isOpen = ref(false)
const selectRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)
const searchQuery = ref('')
const highlightedIndex = ref(-1)
const listboxId = useId()

const selectedOption = computed(() =>
  props.options.find(opt => opt.value === value.value),
)

// 根据搜索查询过滤选项
const filteredOptions = computed(() => {
  if (!searchQuery.value)
    return props.options
  return props.options.filter(opt =>
    opt.label.toLowerCase().includes(searchQuery.value.toLowerCase()),
  )
})

function toggleDropdown() {
  if (isOpen.value)
    closeDropdown(true)
  else
    openDropdown()
}

function openDropdown() {
  isOpen.value = true
}

function closeDropdown(restoreFocus = false) {
  isOpen.value = false
  searchQuery.value = ''
  highlightedIndex.value = -1
  if (restoreFocus)
    nextTick(() => triggerRef.value?.focus())
}

function selectOption(option: SelectOption) {
  value.value = option.value
  closeDropdown(true)
}

function moveHighlight(delta: number) {
  const count = filteredOptions.value.length
  if (count === 0)
    return
  const current = highlightedIndex.value < 0
    ? 0
    : highlightedIndex.value
  highlightedIndex.value = (current + delta + count) % count
  nextTick(() => {
    document.getElementById(`${listboxId}-opt-${highlightedIndex.value}`)?.scrollIntoView({ block: 'nearest' })
  })
}

function onSearchKeydown(e: KeyboardEvent) {
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      moveHighlight(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      moveHighlight(-1)
      break
    case 'Home':
      e.preventDefault()
      highlightedIndex.value = filteredOptions.value.length
        ? 0
        : -1
      break
    case 'End':
      e.preventDefault()
      highlightedIndex.value = filteredOptions.value.length - 1
      break
    case 'Enter': {
      e.preventDefault()
      const option = filteredOptions.value[highlightedIndex.value]
      if (option)
        selectOption(option)
      break
    }
    case 'Escape':
      e.preventDefault()
      closeDropdown(true)
      break
  }
}

// 当前下拉菜单打开时，重置搜索并聚焦搜索输入框
watch(isOpen, async (newValue) => {
  if (newValue) {
    searchQuery.value = ''
    await nextTick()
    const selectedIndex = filteredOptions.value.findIndex(opt => opt.value === value.value)
    highlightedIndex.value = selectedIndex >= 0
      ? selectedIndex
      : (filteredOptions.value.length
          ? 0
          : -1)
    searchInputRef.value?.focus()
  }
  else {
    highlightedIndex.value = -1
  }
})

watch(searchQuery, () => {
  highlightedIndex.value = filteredOptions.value.length
    ? 0
    : -1
})

onClickOutside(selectRef, () => closeDropdown())
</script>

<template>
  <div ref="selectRef" class="relative">
    <!-- 触发按钮: combobox 语义 + 键盘可开合 -->
    <button
      :id="id"
      ref="triggerRef"
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-controls="listboxId"
      :aria-label="ariaLabel"
      class="input-base text-left flex gap-2 w-full items-center justify-between"
      @click="toggleDropdown"
      @keydown.down.prevent="openDropdown"
      @keydown.up.prevent="openDropdown"
      @keydown.esc.stop.prevent="closeDropdown(true)"
    >
      <span :class="{ 'text-gray-400': !selectedOption }" class="truncate">
        {{ selectedOption ? selectedOption.label : placeholder }}
      </span>
      <div
        class="i-carbon-chevron-down text-lg flex-shrink-0 transition-transform duration-200"
        :class="{ 'rotate-180': isOpen }"
        aria-hidden="true"
      />
    </button>

    <!-- 下拉选项面板 -->
    <Transition name="fade">
      <div
        v-if="isOpen"
        class="mt-1 card flex flex-col max-h-60 w-full left-0 top-full absolute z-sticky dark:border-gray-600"
      >
        <!-- 搜索输入区域 -->
        <div class="p-2 border-b flex-shrink-0 relative dark:border-gray-700">
          <div class="i-carbon-search text-lg op-50 left-4 top-1/2 absolute -translate-y-1/2" aria-hidden="true" />
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            type="text"
            placeholder="搜索选项..."
            aria-label="搜索选项"
            aria-autocomplete="list"
            :aria-controls="listboxId"
            :aria-activedescendant="highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined"
            class="input-base !py-1.5 !pl-9"
            @keydown="onSearchKeydown"
          >
        </div>

        <!-- 选项列表 -->
        <div class="p-1 flex-grow overflow-y-auto">
          <div v-if="filteredOptions.length === 0" class="text-sm text-gray-400 p-3 text-center">
            未找到匹配项
          </div>
          <ul v-else :id="listboxId" role="listbox" :aria-label="ariaLabel || placeholder">
            <li
              v-for="(option, index) in filteredOptions"
              :id="`${listboxId}-opt-${index}`"
              :key="String(option.value)"
              role="option"
              :aria-selected="value === option.value"
              class="text-sm px-3 py-2 rounded-md cursor-pointer transition-colors"
              :class="[
                value === option.value ? 'bg-primary/10 text-primary font-semibold' : '',
                highlightedIndex === index ? 'bg-gray-100 dark:bg-gray-700' : '',
              ]"
              @mouseenter="highlightedIndex = index"
              @click="selectOption(option)"
            >
              {{ option.label }}
            </li>
          </ul>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}
</style>
