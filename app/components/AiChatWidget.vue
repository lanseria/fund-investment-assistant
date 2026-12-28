<script setup lang="ts">
import ChatComposer from '~/components/ChatComposer.vue'
import ChatMessageList from '~/components/ChatMessageList.vue'
import ChatSessionList from '~/components/ChatSessionList.vue'
import { useChatStore } from '~/composables/useChatStore'

/** AI 助手悬浮入口与面板外壳：只负责开关、头部与视图切换；会话/消息/输入由子组件承载 */
const chatStore = useChatStore()

const showSessionList = ref(false)

// 是否显示面板
const isOpen = computed(() => chatStore.isOpen)
const currentSession = computed(() =>
  chatStore.sessions.find(s => s.id === chatStore.currentSessionId),
)

// 新建对话
async function handleNewChat() {
  showSessionList.value = false
  await chatStore.createSession()
}

// 选中会话
async function handleSelectSession(id: number) {
  showSessionList.value = false
  await chatStore.selectSession(id)
}

// 删除会话
async function handleDeleteSession(id: number) {
  await chatStore.deleteSession(id)
}

// 打开面板时，若没有当前会话且有历史会话，自动选中第一个
watch(isOpen, (open) => {
  if (open && !chatStore.currentSessionId && chatStore.sessions.length > 0)
    chatStore.selectSession(chatStore.sessions[0]!.id)
})
</script>

<template>
  <div>
    <!-- 悬浮按钮 -->
    <button
      type="button"
      class="text-white rounded-full bg-primary flex h-14 w-14 shadow-lg transition-all duration-300 items-center bottom-6 right-6 justify-center fixed z-fab hover:bg-primary-hover hover:scale-105"
      :class="{ 'scale-90': isOpen }"
      aria-label="AI 助手"
      @click="chatStore.togglePanel()"
    >
      <div
        class="text-2xl"
        :class="chatStore.isStreaming ? 'i-carbon-circle-dash animate-spin' : (isOpen ? 'i-carbon-close' : 'i-carbon-chat-bot')"
        aria-hidden="true"
      />
      <!-- 未读/在线脉冲 -->
      <span
        v-if="!isOpen"
        class="rounded-full bg-green-400 h-3 w-3 ring-2 ring-white right-0 top-0 absolute animate-ping dark:ring-gray-900"
        aria-hidden="true"
      />
    </button>

    <!-- 对话面板 / 居中弹窗 -->
    <Transition name="chat-panel">
      <div
        v-if="isOpen"
        class="flex inset-0 justify-center fixed z-modal"
        :class="chatStore.displayMode === 'dialog'
          ? 'items-center'
          // panel 模式：外层不拦截点击，面板自身 fixed 定位到右下角
          : 'pointer-events-none'"
      >
        <!-- dialog 模式的背景遮罩 -->
        <div
          v-if="chatStore.displayMode === 'dialog'"
          class="bg-black/50 inset-0 absolute backdrop-blur-sm"
          @click="chatStore.togglePanel()"
        />

        <!-- 主容器：panel 右下角 / dialog 居中放大 -->
        <div
          class="chat-container border border-gray-200 rounded-2xl bg-white flex flex-col shadow-2xl overflow-hidden dark:border-gray-700 dark:bg-gray-800"
          :class="chatStore.displayMode === 'dialog'
            ? 'relative h-[85vh] w-[min(900px,calc(100vw-2rem))]'
            // panel 模式重新启用点击，并 fixed 到右下角
            : 'pointer-events-auto h-[600px] w-[400px] max-h-[calc(100vh-8rem)] max-w-[calc(100vw-2rem)] bottom-24 right-6 fixed'"
          role="dialog"
          aria-label="AI 助手"
        >
          <!-- 顶栏 -->
          <div class="px-4 py-3 border-b border-gray-200 bg-gray-50/80 flex shrink-0 items-center justify-between dark:border-gray-700 dark:bg-gray-900/40">
            <div class="flex gap-2.5 min-w-0 items-center">
              <div class="rounded-lg bg-primary/10 flex shrink-0 h-8 w-8 items-center justify-center dark:bg-primary/20">
                <div class="i-carbon-chat-bot text-lg text-primary" aria-hidden="true" />
              </div>
              <span class="font-bold truncate">
                {{ showSessionList ? '历史会话' : (currentSession?.title || 'AI 助手') }}
              </span>
            </div>
            <div class="flex shrink-0 gap-1 items-center">
              <button
                v-if="!showSessionList"
                type="button"
                class="p-1.5 icon-btn rounded-md transition-colors hover:bg-gray-200/60 focus-visible:ring-1 focus-visible:ring-primary dark:hover:bg-gray-700"
                title="历史会话"
                aria-label="历史会话"
                @click="showSessionList = true"
              >
                <div class="i-carbon-list" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="p-1.5 icon-btn rounded-md transition-colors hover:bg-gray-200/60 focus-visible:ring-1 focus-visible:ring-primary dark:hover:bg-gray-700"
                :title="showSessionList ? '返回对话' : '新对话'"
                :aria-label="showSessionList ? '返回对话' : '新对话'"
                @click="showSessionList ? (showSessionList = false) : handleNewChat()"
              >
                <div :class="showSessionList ? 'i-carbon-arrow-left' : 'i-carbon-add'" aria-hidden="true" />
              </button>
              <!-- 切换展示模式：panel ↔ dialog -->
              <button
                type="button"
                class="p-1.5 icon-btn rounded-md transition-colors hover:bg-gray-200/60 focus-visible:ring-1 focus-visible:ring-primary dark:hover:bg-gray-700"
                :title="chatStore.displayMode === 'dialog' ? '收起为悬浮窗' : '放大显示'"
                :aria-label="chatStore.displayMode === 'dialog' ? '收起为悬浮窗' : '放大显示'"
                @click="chatStore.toggleDisplayMode()"
              >
                <div :class="chatStore.displayMode === 'dialog' ? 'i-carbon-minimize' : 'i-carbon-maximize'" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="p-1.5 icon-btn rounded-md transition-colors hover:bg-gray-200/60 focus-visible:ring-1 focus-visible:ring-primary dark:hover:bg-gray-700"
                title="关闭"
                aria-label="关闭 AI 助手"
                @click="chatStore.togglePanel()"
              >
                <div class="i-carbon-close" aria-hidden="true" />
              </button>
            </div>
          </div>

          <!-- 会话列表视图 -->
          <ChatSessionList
            v-if="showSessionList"
            :sessions="chatStore.sessions"
            :current-session-id="chatStore.currentSessionId"
            @select="handleSelectSession"
            @delete="handleDeleteSession"
          />

          <!-- 对话视图 -->
          <template v-else>
            <ChatMessageList />
            <ChatComposer />
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* 面板过渡：淡入 + 轻微上浮放大 */
.chat-panel-enter-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
.chat-panel-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease-in;
}
.chat-panel-enter-from,
.chat-panel-leave-to {
  opacity: 0;
  transform: translateY(1rem) scale(0.98);
}

/* 用户偏好减少动效时，仅保留淡入淡出 */
@media (prefers-reduced-motion: reduce) {
  .chat-panel-enter-active,
  .chat-panel-leave-active {
    transition: opacity 0.2s ease;
  }
  .chat-panel-enter-from,
  .chat-panel-leave-to {
    transform: none;
  }
}
</style>
