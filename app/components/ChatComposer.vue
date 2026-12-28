<script setup lang="ts">
import { useChatStore } from '~/composables/useChatStore'

/** AI 助手输入区：Enter 发送、Shift+Enter 换行 */
const chatStore = useChatStore()
const inputText = ref('')

async function handleSend() {
  const text = inputText.value.trim()
  if (!text || chatStore.isStreaming)
    return
  inputText.value = ''
  await chatStore.sendMessage(text)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    handleSend()
  }
}
</script>

<template>
  <div class="p-3 border-t border-gray-200 bg-gray-50/80 shrink-0 dark:border-gray-700 dark:bg-gray-900/40">
    <div class="flex gap-2 items-end">
      <textarea
        v-model="inputText"
        class="text-sm input-base flex-1 max-h-32 resize-none transition-colors disabled:op-60 disabled:cursor-not-allowed"
        rows="1"
        placeholder="输入消息，Enter 发送，Shift+Enter 换行"
        aria-label="输入消息"
        :disabled="chatStore.isStreaming"
        @keydown="onKeydown"
      />
      <button
        type="button"
        class="btn px-3 py-2 flex-shrink-0 gap-1"
        :disabled="!inputText.trim() || chatStore.isStreaming"
        :aria-label="chatStore.isStreaming ? '发送中' : '发送消息'"
        @click="handleSend()"
      >
        <div v-if="chatStore.isStreaming" class="i-carbon-circle-dash animate-spin" aria-hidden="true" />
        <div v-else class="i-carbon-send" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
