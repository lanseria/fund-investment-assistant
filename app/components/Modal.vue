<script setup lang="ts">
import { useScrollLock } from '@vueuse/core'
import { useId } from 'vue'

const props = defineProps<{
  modelValue: boolean // 使用 v-model 控制模态框的显示与隐藏
  title: string
}>()

const emit = defineEmits(['update:model-value'])

const titleId = useId()
const panelRef = ref<HTMLElement | null>(null)
const previouslyFocused = ref<HTMLElement | null>(null)
const isBodyLocked = useScrollLock(document.body)

// 点击背景或按 Esc 键关闭模态框
function closeModal() {
  emit('update:model-value', false)
}

// 可聚焦元素列表(用于 Tab 焦点循环)
function getFocusable(): HTMLElement[] {
  if (!panelRef.value)
    return []
  return Array.from(panelRef.value.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter(el => el.getClientRects().length > 0)
}

// Esc 关闭 + Tab 焦点陷阱
function onKeydown(e: KeyboardEvent) {
  if (!props.modelValue)
    return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeModal()
    return
  }
  if (e.key !== 'Tab')
    return
  const focusable = getFocusable()
  if (focusable.length === 0) {
    e.preventDefault()
    panelRef.value?.focus()
    return
  }
  const first = focusable[0]!
  const last = focusable[focusable.length - 1]!
  const active = document.activeElement as HTMLElement | null
  if (e.shiftKey && (active === first || active === panelRef.value)) {
    e.preventDefault()
    last.focus()
  }
  else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

watch(() => props.modelValue, async (open) => {
  if (open) {
    previouslyFocused.value = document.activeElement as HTMLElement | null
    isBodyLocked.value = true
    await nextTick()
    // 优先聚焦带 autofocus 的控件(如危险确认输入框)，否则聚焦对话框本身
    const autofocusEl = panelRef.value?.querySelector<HTMLElement>('[autofocus]')
    ;(autofocusEl ?? panelRef.value)?.focus()
  }
  else {
    isBodyLocked.value = false
    const previous = previouslyFocused.value
    previouslyFocused.value = null
    // 等弹窗隐藏后再归还焦点
    await nextTick()
    previous?.focus?.()
  }
}, { flush: 'post' })

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  isBodyLocked.value = false
})
</script>

<template>
  <!-- Teleport 到 body：避免被页面容器的 transform/overflow/层叠上下文裁切 -->
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="modelValue"
        class="p-4 flex items-center inset-0 justify-center fixed z-modal"
      >
        <!-- 背景遮罩 -->
        <div
          class="bg-black/50 inset-0 absolute"
          aria-hidden="true"
          @click="closeModal"
        />

        <!-- 模态框内容面板 -->
        <div
          ref="panelRef"
          class="p-6 rounded-lg bg-white max-h-[calc(100dvh-2rem)] max-w-lg w-full shadow-xl relative overflow-y-auto focus:outline-none dark:bg-gray-800"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
        >
          <!-- 头部 -->
          <div class="pb-4 border-b flex gap-4 items-center justify-between dark:border-gray-700">
            <h3 :id="titleId" class="text-xl font-bold">
              {{ title }}
            </h3>
            <button
              type="button"
              class="text-xl icon-btn"
              aria-label="关闭"
              title="关闭"
              @click="closeModal"
            >
              <div i-carbon-close aria-hidden="true" />
            </button>
          </div>

          <!-- 内容区域 (通过插槽传入) -->
          <div class="mt-4">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.2s ease;
}
.modal-enter-active > div:last-child,
.modal-leave-active > div:last-child {
  transition: transform 0.2s ease;
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from > div:last-child,
.modal-leave-to > div:last-child {
  transform: scale(0.97);
}
</style>
