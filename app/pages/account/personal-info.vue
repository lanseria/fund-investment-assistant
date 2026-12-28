<script setup lang="ts">
import { deriveHistoricalLoss } from '~~/shared/cumulativeLoss'
import AiSettingsPanel from '~/components/AiSettingsPanel.vue'
import { appName } from '~/constants'
import { apiFetch } from '~/utils/api'
import { formatCurrency } from '~/utils/format'

definePageMeta({
  layout: 'account',
})

useHead({
  title: `个人信息 - ${appName}`,
})

const authStore = useAuthStore()
const holdingStore = useHoldingStore()
const toast = useToast()
const { confirm } = useConfirm()
const isToggling = ref(false)

// 投资概览数据：复用持仓 store 的 summary（含总资产/市值/盈亏/持仓数）
const { summary, isRefreshing } = storeToRefs(holdingStore)

// 表单数据 (直接绑定到组件，但独立于 authStore 以便编辑)
const aiForm = reactive({
  aiMode: 'off' as 'auto' | 'draft' | 'off',
  aiSystemPrompt: '',
})

// 可用现金编辑状态
const isEditingCash = ref(false)
const localAvailableCash = ref(0)
const isSavingCash = ref(false)

// 累计亏损编辑状态 (用户输入累计总额, 后端自动反推历史亏损)
const isEditingCumulativeLoss = ref(false)
const localCumulativeLoss = ref<number | string>(0)
const isSavingCumulativeLoss = ref(false)

// 编辑时的实时预览: 历史亏损 = 录入累计亏损 + 当前持仓累计持有收益
// (持仓"持有收益"合计, 按最新确认净值; 不是今日预估盈亏 totalProfitLoss)
const previewHistoricalLoss = computed(() => {
  const input = Number(localCumulativeLoss.value)
  if (localCumulativeLoss.value === '' || !Number.isFinite(input))
    return null
  return deriveHistoricalLoss(input, summary.value?.totalHoldingProfit ?? 0)
})

function startEditCumulativeLoss() {
  localCumulativeLoss.value = summary.value?.cumulativeLoss ?? 0
  isEditingCumulativeLoss.value = true
}

async function saveCumulativeLoss() {
  const value = Number(localCumulativeLoss.value)
  if (localCumulativeLoss.value === '' || !Number.isFinite(value)) {
    toast.error('请输入有效的累计亏损金额')
    return
  }
  isSavingCumulativeLoss.value = true
  try {
    await apiFetch('/api/user/cumulative-loss', {
      method: 'PUT',
      body: { cumulativeLoss: value },
    })
    await holdingStore.fetchHoldings()
    isEditingCumulativeLoss.value = false
    toast.success('累计亏损已更新，历史亏损已自动重算')
  }
  catch (e: any) {
    toast.error(`保存失败: ${e.data?.statusMessage || e.message}`)
  }
  finally {
    isSavingCumulativeLoss.value = false
  }
}

// 修改密码相关
const pwdForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const isChangingPassword = ref(false)

// 初始化
watch(() => authStore.user, (u) => {
  if (u) {
    aiForm.aiMode = u.aiMode || 'off'
    aiForm.aiSystemPrompt = u.aiSystemPrompt || ''
    localAvailableCash.value = u.availableCash
      ? Number(u.availableCash)
      : 0
  }
}, { immediate: true })

// 保存可用现金
async function saveCash() {
  isSavingCash.value = true
  try {
    await apiFetch('/api/user/ai-status', {
      method: 'PUT',
      body: { availableCash: localAvailableCash.value },
    })
    if (authStore.user) {
      authStore.user.availableCash = String(localAvailableCash.value)
    }
    // 现金变了, 总资产/累计亏损等 summary 依赖它的字段要同步刷新
    await holdingStore.fetchHoldings()
    isEditingCash.value = false
    toast.success('可用现金已更新')
  }
  catch (e: any) {
    toast.error(`保存失败: ${e.message}`)
  }
  finally {
    isSavingCash.value = false
  }
}

// 提交修改密码
async function handleChangePassword() {
  if (pwdForm.newPassword.length < 6) {
    toast.error('新密码至少6位')
    return
  }
  if (pwdForm.newPassword !== pwdForm.confirmPassword) {
    toast.error('两次输入的新密码不一致')
    return
  }
  isChangingPassword.value = true
  try {
    await apiFetch('/api/user/password', {
      method: 'PUT',
      body: {
        oldPassword: pwdForm.oldPassword,
        newPassword: pwdForm.newPassword,
      },
    })
    toast.success('密码修改成功')
    pwdForm.oldPassword = ''
    pwdForm.newPassword = ''
    pwdForm.confirmPassword = ''
  }
  catch (e: any) {
    toast.error(`修改失败: ${e.data?.statusMessage || '未知错误'}`)
  }
  finally {
    isChangingPassword.value = false
  }
}

// 处理开关 (Immediate Mode)
async function handleChangeMode(newState: 'auto' | 'draft' | 'off') {
  if (!(await confirm({
    title: '切换 AI 模式',
    message: `确定要将 AI 模式切换为 [${newState}] 吗？`,
    confirmLabel: '切换',
  }))) {
    return
  }

  isToggling.value = true
  try {
    await apiFetch('/api/user/ai-status', {
      method: 'PUT',
      body: { aiMode: newState },
    })
    if (authStore.user)
      authStore.user.aiMode = newState
    aiForm.aiMode = newState
    toast.success(`AI 模式已切换为 ${newState}`)
  }
  catch (e: any) {
    toast.error(`操作失败: ${e.data?.statusMessage || '未知错误'}`)
  }
  finally {
    isToggling.value = false
  }
}

// 处理配置保存 (Immediate Mode)
async function handleSaveConfig() {
  isToggling.value = true
  try {
    await apiFetch('/api/user/ai-status', {
      method: 'PUT',
      body: {
        aiSystemPrompt: aiForm.aiSystemPrompt || null,
      },
    })
    toast.success('AI 配置已保存')
  }
  catch (e: any) {
    toast.error(`保存失败: ${e.message}`)
  }
  finally {
    isToggling.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader title="个人信息" />

    <div v-if="authStore.user" class="space-y-4">
      <!-- 投资概览（信息对称：补全用户自己的总资产/持仓数） -->
      <InvestmentOverviewCard
        :summary="summary"
        :available-cash="authStore.user.availableCash"
        :is-refreshing="isRefreshing"
      />

      <!-- 基础信息卡片 -->
      <div class="p-4 border rounded-lg bg-white space-y-3 dark:border-gray-700 dark:bg-gray-800">
        <div class="flex items-center">
          <span class="text-gray-500 flex-shrink-0 w-24">用户名:</span>
          <span class="font-semibold">{{ authStore.user.username }}</span>
        </div>
        <div class="flex items-center">
          <span class="text-gray-500 flex-shrink-0 w-24">角色:</span>
          <span class="text-xs px-2 py-1 rounded-full" :class="authStore.isAdmin ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'">
            {{ authStore.user.role }}
          </span>
        </div>
        <div class="flex items-center">
          <span class="text-gray-500 flex-shrink-0 w-24">用户 ID:</span>
          <span class="font-mono">{{ authStore.user.id }}</span>
        </div>

        <!-- 可用现金编辑行 -->
        <div class="flex h-8 items-center">
          <span class="text-gray-500 flex-shrink-0 w-24">可用现金:</span>

          <!-- 查看模式 -->
          <div v-if="!isEditingCash" class="group flex gap-3 items-center">
            <span class="text-lg text-gray-800 font-bold font-mono tabular-nums dark:text-gray-200">
              {{ formatCurrency(authStore.user.availableCash) }}
            </span>
            <button
              class="text-xs text-primary icon-btn opacity-0 transition-opacity group-hover:opacity-100 sm:opacity-100"
              title="修改现金余额"
              @click="isEditingCash = true"
            >
              <div i-carbon-edit />
            </button>
            <span class="text-xs text-gray-400"> (买入扣除/卖出增加)</span>
          </div>

          <!-- 编辑模式 -->
          <div v-else class="flex gap-2 items-center">
            <div class="w-40 relative">
              <span class="text-sm text-gray-500 left-2 top-1/2 absolute -translate-y-1/2">¥</span>
              <input
                v-model.number="localAvailableCash"
                type="number"
                step="0.01"
                class="text-sm input-base !py-1 !pl-6"
                @keyup.enter="saveCash"
              >
            </div>
            <button
              class="text-green-500 p-1 border icon-btn rounded dark:border-green-900/50 hover:bg-green-50 dark:hover:bg-green-900/20"
              :disabled="isSavingCash"
              title="保存"
              @click="saveCash"
            >
              <div i-carbon-checkmark />
            </button>
            <button
              class="text-gray-400 p-1 border icon-btn rounded dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
              title="取消"
              @click="isEditingCash = false; localAvailableCash = Number(authStore.user?.availableCash || 0)"
            >
              <div i-carbon-close />
            </button>
          </div>
        </div>

        <!-- 累计亏损编辑行: 录入累计总额, 自动反推历史亏损 -->
        <div class="flex flex-col gap-1 min-h-8 sm:flex-row sm:items-center">
          <span class="text-gray-500 flex-shrink-0 w-24">累计亏损:</span>

          <!-- 查看模式 -->
          <div v-if="!isEditingCumulativeLoss" class="group flex flex-wrap gap-2 gap-y-1 items-center">
            <span class="text-lg text-gray-800 font-bold font-mono tabular-nums dark:text-gray-200">
              {{ formatCurrency(summary?.cumulativeLoss ?? 0) }}
            </span>
            <button
              class="text-xs text-primary icon-btn opacity-0 transition-opacity group-hover:opacity-100 sm:opacity-100"
              title="修改累计亏损"
              @click="startEditCumulativeLoss"
            >
              <div i-carbon-edit />
            </button>
            <span class="text-xs text-gray-400">
              (正数=亏损, 负数=盈利; 历史亏损 {{ formatCurrency(summary?.historicalLoss ?? 0) }} + 当前持仓亏损 {{ formatCurrency(summary?.currentLoss ?? 0) }}, 按持仓“持有收益”合计)
            </span>
          </div>

          <!-- 编辑模式 -->
          <div v-else class="flex flex-col gap-1">
            <div class="flex gap-2 items-center">
              <div class="w-40 relative">
                <span class="text-sm text-gray-500 left-2 top-1/2 absolute -translate-y-1/2">¥</span>
                <input
                  v-model.number="localCumulativeLoss"
                  type="number"
                  step="0.01"
                  class="text-sm input-base !py-1 !pl-6"
                  placeholder="累计亏损总额"
                  @keyup.enter="saveCumulativeLoss"
                >
              </div>
              <button
                class="text-green-500 p-1 border icon-btn rounded dark:border-green-900/50 hover:bg-green-50 dark:hover:bg-green-900/20"
                :disabled="isSavingCumulativeLoss"
                title="保存"
                @click="saveCumulativeLoss"
              >
                <div i-carbon-checkmark />
              </button>
              <button
                class="text-gray-400 p-1 border icon-btn rounded dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                title="取消"
                @click="isEditingCumulativeLoss = false; localCumulativeLoss = summary?.cumulativeLoss ?? 0"
              >
                <div i-carbon-close />
              </button>
            </div>
            <span class="text-xs text-gray-400 max-w-lg">
              输入累计亏损总额(正数=亏损, 负数=盈利)，保存后自动反推历史亏损：
              <span class="font-mono">{{ previewHistoricalLoss === null ? '-' : formatCurrency(previewHistoricalLoss) }}</span>
            </span>
          </div>
        </div>
      </div>

      <!-- 修改密码卡片 -->
      <div class="p-4 border rounded-lg bg-white space-y-3 dark:border-gray-700 dark:bg-gray-800">
        <h2 class="text-sm text-gray-500 font-semibold dark:text-gray-400">
          修改密码
        </h2>
        <form class="max-w-md space-y-3" @submit.prevent="handleChangePassword">
          <div>
            <label class="text-sm font-medium mb-1 block">旧密码</label>
            <input
              v-model="pwdForm.oldPassword"
              type="password"
              class="input-base"
              autocomplete="current-password"
              required
            >
          </div>
          <div>
            <label class="text-sm font-medium mb-1 block">新密码</label>
            <input
              v-model="pwdForm.newPassword"
              type="password"
              class="input-base"
              placeholder="至少6位"
              autocomplete="new-password"
              required
            >
          </div>
          <div>
            <label class="text-sm font-medium mb-1 block">确认新密码</label>
            <input
              v-model="pwdForm.confirmPassword"
              type="password"
              class="input-base"
              placeholder="再次输入新密码"
              autocomplete="new-password"
              required
            >
          </div>
          <div class="flex justify-end">
            <button
              type="submit"
              class="btn"
              :disabled="isChangingPassword || !pwdForm.oldPassword || pwdForm.newPassword.length < 6 || pwdForm.newPassword !== pwdForm.confirmPassword"
            >
              {{ isChangingPassword ? '保存中...' : '修改密码' }}
            </button>
          </div>
        </form>
      </div>

      <!-- AI 设置组件 -->
      <AiSettingsPanel
        v-model:ai-mode="aiForm.aiMode"
        v-model:ai-system-prompt="aiForm.aiSystemPrompt"
        mode="immediate"
        :loading="isToggling"
        @change-mode="handleChangeMode"
        @save-config="handleSaveConfig"
      />

      <!-- API Token 面板 -->
      <ApiTokenPanel />
    </div>
  </div>
</template>
