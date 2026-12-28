<script setup lang="ts">
import type { ChatMessage } from '~/composables/useChatStore'
import MarkdownIt from 'markdown-exit'
import { useChatStore } from '~/composables/useChatStore'

/** AI 助手消息区：空态/快捷问题、工具调用卡片、Markdown 消息与自动滚动 */
const chatStore = useChatStore()

// markdown-exit 实例（安全配置：禁用原始 HTML，把换行渲染为 <br>）
const md = new MarkdownIt({
  html: false,
  breaks: true,
  linkify: true,
})

const messagesContainer = ref<HTMLElement | null>(null)

// 工具名 → 中文友好标签 + 图标
const TOOL_META: Record<string, { label: string, icon: string }> = {
  get_portfolio: { label: '查询持仓', icon: 'i-carbon-portfolio' },
  get_fund_details: { label: '基金诊断', icon: 'i-carbon-analytics' },
  submit_trade_order: { label: '下单交易', icon: 'i-carbon-trading' },
  manage_pending_transactions: { label: '管理挂单', icon: 'i-carbon-list-checked' },
  manage_watchlist: { label: '管理自选', icon: 'i-carbon-favorite' },
  get_market_index: { label: '市场行情', icon: 'i-carbon-chart-line-smooth' },
  manage_sectors: { label: '板块字典', icon: 'i-carbon-grid' },
  admin_manage_users: { label: '用户管理', icon: 'i-carbon-user-multiple' },
  manage_ai_settings: { label: 'AI设置', icon: 'i-carbon-settings-adjust' },
}

function toolMeta(name: string) {
  return TOOL_META[name] || { label: name, icon: 'i-carbon-tool' }
}

/** 自动滚动到底部 */
function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value)
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
  })
}

watch(() => chatStore.messages.length, scrollToBottom)
// 流式内容变化时也滚动
watch(() => chatStore.messages.at(-1)?.content, scrollToBottom)
onMounted(scrollToBottom)

// 折叠的工具结果（按 toolCallId 记录展开状态）
const expandedResults = ref<Set<string>>(new Set())
function toggleResult(id: string) {
  if (expandedResults.value.has(id))
    expandedResults.value.delete(id)
  else
    expandedResults.value.add(id)
}

// 使用 markdown-exit 渲染（标题/列表/粗体/代码块/链接等完整语法）
function renderMarkdown(text: string): string {
  if (!text)
    return ''
  return md.render(text)
}

// 快捷问题
const QUICK_PROMPTS = [
  { text: '查看我的持仓', icon: 'i-carbon-portfolio' },
  { text: '今天大盘怎么样？', icon: 'i-carbon-chart-line-smooth' },
  { text: '诊断基金 161725', icon: 'i-carbon-analytics' },
  { text: '分析我的自选和持仓中，板块主力资金走强的基金', icon: 'i-carbon-growth' },
]

async function sendQuick(text: string) {
  if (chatStore.isStreaming)
    return
  await chatStore.sendMessage(text)
}

function shouldShowQuickPrompts(msg: ChatMessage) {
  return msg.role === 'assistant' && msg.streaming && !msg.content && !(msg.toolCalls?.length)
}
</script>

<template>
  <!-- 消息区 -->
  <div
    ref="messagesContainer"
    class="nice-scroll p-4 overscroll-contain flex-1 overflow-y-auto space-y-4"
    role="log"
    aria-live="polite"
    aria-label="对话消息"
  >
    <!-- 空状态 -->
    <div
      v-if="chatStore.messages.length === 0"
      class="px-2 text-center flex flex-col gap-5 h-full items-center justify-center"
    >
      <div class="rounded-full bg-primary/10 flex h-20 w-20 items-center justify-center dark:bg-primary/20">
        <div class="i-carbon-chat-bot text-4xl text-primary op-80" />
      </div>
      <div>
        <p class="font-bold mb-1">
          👋 你好，我是你的 AI 投资助手
        </p>
        <p class="text-sm text-gray-500 dark:text-gray-400">
          可以问我持仓、行情，或让我帮你下单
        </p>
      </div>
      <div class="flex flex-col gap-2 max-w-md w-full">
        <button
          v-for="p in QUICK_PROMPTS"
          :key="p.text"
          type="button"
          class="text-sm px-3 py-2.5 border border-gray-200 rounded-lg flex gap-2 transition-all duration-200 items-center dark:border-gray-600 hover:border-primary/50 hover:bg-primary/5 disabled:op-50 disabled:pointer-events-none active:scale-[0.98] dark:hover:bg-primary/10"
          :disabled="chatStore.isStreaming"
          @click="sendQuick(p.text)"
        >
          <div :class="p.icon" class="text-primary shrink-0" />
          {{ p.text }}
        </button>
      </div>
    </div>

    <!-- 消息列表 -->
    <div
      v-for="(msg, idx) in chatStore.messages"
      :key="idx"
      class="flex flex-col gap-2"
      :class="msg.role === 'user' ? 'items-end' : 'items-start'"
    >
      <!-- 工具调用卡片（仅 assistant） -->
      <template v-if="msg.role === 'assistant' && msg.toolCalls?.length">
        <div
          v-for="tc in msg.toolCalls"
          :key="tc.toolCallId"
          class="text-sm border border-gray-200 rounded-lg w-full overflow-hidden dark:border-gray-600"
        >
          <button
            type="button"
            class="px-3 py-2 bg-gray-50 flex gap-2 w-full transition-colors items-center dark:bg-gray-900/40 hover:bg-gray-100 dark:hover:bg-gray-900/70"
            :aria-expanded="!!(tc.result && expandedResults.has(tc.toolCallId))"
            @click="toggleResult(tc.toolCallId)"
          >
            <div :class="toolMeta(tc.name).icon" class="text-primary shrink-0" aria-hidden="true" />
            <span class="font-medium text-left flex-1 truncate">{{ toolMeta(tc.name).label }}</span>
            <!-- 状态徽章 -->
            <span v-if="tc.pending" class="text-xs text-gray-500 px-2 py-0.5 rounded-full bg-gray-500/10 flex shrink-0 gap-1 items-center dark:text-gray-400">
              <div class="i-carbon-circle-dash text-sm animate-spin" /> 执行中
            </span>
            <span v-else-if="tc.isError" class="text-xs text-red-500 px-2 py-0.5 rounded-full bg-red-500/10 flex shrink-0 gap-1 items-center">
              <div class="i-carbon-close-filled text-sm" /> 失败
            </span>
            <span v-else-if="tc.result" class="text-xs text-green-600 px-2 py-0.5 rounded-full bg-green-500/10 flex shrink-0 gap-1 items-center dark:text-green-400">
              <div class="i-carbon-checkmark-filled text-sm" /> 完成
            </span>
            <div
              v-if="tc.result"
              class="i-carbon-chevron-down text-xs text-gray-400 shrink-0 transition-transform"
              :class="{ 'rotate-180': expandedResults.has(tc.toolCallId) }"
            />
          </button>
          <!-- 工具结果（折叠） -->
          <div
            v-if="tc.result && expandedResults.has(tc.toolCallId)"
            class="nice-scroll text-xs text-gray-600 font-mono px-3 py-2 border-t border-gray-200 bg-white max-h-48 whitespace-pre-wrap overflow-y-auto dark:text-gray-300 dark:border-gray-700 dark:bg-gray-900/30"
          >
            {{ tc.result }}
          </div>
        </div>
      </template>

      <!-- 文本气泡 -->
      <div
        v-if="msg.content || (msg.role === 'assistant' && msg.streaming && !msg.toolCalls?.length)"
        class="text-sm leading-relaxed px-3.5 py-2 rounded-2xl max-w-[85%] break-words"
        :class="msg.role === 'user'
          ? 'bg-primary text-white rounded-br-sm shadow-sm'
          : 'bg-gray-100 dark:bg-gray-700 rounded-bl-sm'"
      >
        <template v-if="msg.role === 'user'">
          <span class="whitespace-pre-wrap">{{ msg.content }}</span>
        </template>
        <template v-else>
          <!-- 思考占位 -->
          <span v-if="shouldShowQuickPrompts(msg)" class="text-gray-400 py-0.5 flex gap-1 items-center">
            <span class="rounded-full bg-gray-400 h-1.5 w-1.5 inline-block animate-bounce dark:bg-gray-500" />
            <span class="rounded-full bg-gray-400 h-1.5 w-1.5 inline-block [animation-delay:150ms] animate-bounce dark:bg-gray-500" />
            <span class="rounded-full bg-gray-400 h-1.5 w-1.5 inline-block [animation-delay:300ms] animate-bounce dark:bg-gray-500" />
            思考中...
          </span>
          <div v-else class="max-w-none prose prose-sm dark:prose-invert" v-html="renderMarkdown(msg.content)" />
        </template>
        <!-- 流式光标 -->
        <span v-if="msg.role === 'assistant' && msg.streaming && msg.content" class="ml-0.5 align-middle rounded-full bg-primary h-4 w-1.5 inline-block animate-pulse" />
      </div>
    </div>
  </div>
</template>
