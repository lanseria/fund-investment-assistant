<script setup lang="ts">
import type { ChatSession } from '~/composables/useChatStore'

/** AI 助手历史会话列表（纯展示 + 事件） */
defineProps<{
  sessions: ChatSession[]
  currentSessionId: number | null
}>()

const emit = defineEmits<{
  select: [id: number]
  delete: [id: number]
}>()
</script>

<template>
  <div class="nice-scroll p-3 overscroll-contain flex-1 overflow-y-auto space-y-1" role="list" aria-label="历史会话">
    <div
      v-for="s in sessions"
      :key="s.id"
      class="px-3 py-2.5 text-left border rounded-lg flex gap-2 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
      :class="s.id === currentSessionId
        ? 'bg-primary/10 border-primary/30 dark:bg-primary/20 dark:border-primary/40'
        : 'border-transparent'"
      role="listitem"
    >
      <button
        type="button"
        class="text-left flex flex-1 gap-2 min-w-0 items-center"
        @click="emit('select', s.id)"
      >
        <div class="i-carbon-chat text-gray-400 flex-shrink-0" aria-hidden="true" />
        <div class="flex-1 min-w-0">
          <div class="text-sm truncate">
            {{ s.title }}
          </div>
          <div class="text-xs text-gray-400">
            {{ new Date(s.updatedAt).toLocaleString('zh-CN') }}
          </div>
        </div>
      </button>
      <button
        type="button"
        class="text-gray-400 p-1.5 rounded-md flex-shrink-0 transition-colors hover:text-red-500 hover:bg-red-500/10"
        title="删除会话"
        aria-label="删除会话"
        @click.stop="emit('delete', s.id)"
      >
        <div class="i-carbon-trash-can" aria-hidden="true" />
      </button>
    </div>
    <div v-if="sessions.length === 0" class="text-sm text-gray-400 py-8 text-center">
      暂无历史会话
    </div>
  </div>
</template>
