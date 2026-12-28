<script setup lang="ts">
import { appName, SECTOR_DICT_TYPE } from '~/constants'
import { apiFetch, getErrorMessage } from '~/utils/api'

definePageMeta({
  layout: 'account',
})

useHead({
  title: `基金管理 - ${appName}`,
})

// 基金列表项类型 (与后端 GET /api/admin/funds 返回结构对应)
interface AdminFundItem {
  code: string
  name: string
  fundType: 'open' | 'qdii_lof'
  sector: string | null
  yesterdayNav: string
  todayEstimateNav: number | null
  percentageChange: number | null
  todayEstimateUpdateTime: string | null
  holderCount: number
  watcherCount: number
}

const { data: funds, pending, error, refresh } = useAsyncData<AdminFundItem[]>('admin-funds', () =>
  apiFetch<AdminFundItem[]>('/api/admin/funds'))

const dictStore = useDictStore()
const toast = useToast()

// 板块下拉选项
const sectorOptions = computed(() => {
  const options = dictStore.getDictData(SECTOR_DICT_TYPE)
  return [
    { value: null, label: '-- 不设置 --' },
    ...options.map(opt => ({ value: opt.value, label: `${opt.label} (${opt.value})` })),
  ]
})

// --- 搜索与筛选 (前端过滤) ---
const searchKeyword = ref('')
const filterType = ref<'all' | 'open' | 'qdii_lof'>('all')
const fundTypeFilters = [
  { label: '全部', value: 'all' },
  { label: '普通开放式', value: 'open' },
  { label: 'QDII/LOF', value: 'qdii_lof' },
] as const

const filteredFunds = computed(() => {
  if (!funds.value)
    return []
  const keyword = searchKeyword.value.trim().toLowerCase()
  return funds.value.filter((f) => {
    const matchType = filterType.value === 'all' || f.fundType === filterType.value
    const matchKeyword = !keyword
      || f.code.includes(keyword)
      || f.name.toLowerCase().includes(keyword)
    return matchType && matchKeyword
  })
})

// 前端分页：筛选/搜索变化时自动回到第一页
const {
  currentPage,
  totalPages,
  pagedItems: pagedFunds,
  total: filteredTotal,
} = usePagination(filteredFunds, { pageSize: 20 })

// --- 新增基金 Modal ---
const isAddModalOpen = ref(false)
const addForm = reactive({ code: '' })
const isSubmitting = ref(false)

function openAddModal() {
  addForm.code = ''
  isAddModalOpen.value = true
}

async function handleAddFund() {
  const code = addForm.code.trim()
  if (!/^\d{6}$/.test(code)) {
    toast.warning('请输入有效的6位数字基金代码')
    return
  }
  isSubmitting.value = true
  try {
    await apiFetch('/api/admin/funds', {
      method: 'POST',
      body: { code },
    })
    isAddModalOpen.value = false
    await refresh()
    toast.success(`基金 ${code} 添加成功`)
  }
  catch (err: any) {
    toast.error(`添加失败: ${getErrorMessage(err, '未知错误')}`)
  }
  finally {
    isSubmitting.value = false
  }
}

// --- 编辑基金 Modal ---
const isEditModalOpen = ref(false)
const editingFund = ref<AdminFundItem | null>(null)
const editForm = reactive({
  name: '',
  sector: null as string | null,
  fundType: 'open' as 'open' | 'qdii_lof',
})

const fundTypeOptions = [
  { value: 'open', label: '普通开放式 (open)' },
  { value: 'qdii_lof', label: 'QDII/LOF (qdii_lof)' },
]

function openEditModal(fund: AdminFundItem) {
  editingFund.value = fund
  editForm.name = fund.name
  editForm.sector = fund.sector
  editForm.fundType = fund.fundType
  isEditModalOpen.value = true
}

async function handleEditFund() {
  if (!editingFund.value)
    return
  if (!editForm.name.trim()) {
    toast.warning('基金名称不能为空')
    return
  }
  isSubmitting.value = true
  try {
    await apiFetch(`/api/admin/funds/${editingFund.value.code}`, {
      method: 'PUT',
      body: {
        name: editForm.name.trim(),
        sector: editForm.sector,
        fundType: editForm.fundType,
      },
    })
    isEditModalOpen.value = false
    await refresh()
    toast.success('修改成功')
  }
  catch (err: any) {
    toast.error(`修改失败: ${getErrorMessage(err, '未知错误')}`)
  }
  finally {
    isSubmitting.value = false
  }
}

// --- 删除基金 (强制级联，输入代码二次确认) ---
const isDeleteModalOpen = ref(false)
const deletingFund = ref<AdminFundItem | null>(null)
const deleteConfirmCode = ref('')

function openDeleteModal(fund: AdminFundItem) {
  deletingFund.value = fund
  deleteConfirmCode.value = ''
  isDeleteModalOpen.value = true
}

async function handleDeleteFund() {
  if (!deletingFund.value)
    return
  // 必须输入完全一致的基金代码才允许删除
  if (deleteConfirmCode.value.trim() !== deletingFund.value.code) {
    toast.warning('输入的基金代码不匹配，请重新输入')
    return
  }
  isSubmitting.value = true
  try {
    await apiFetch(`/api/admin/funds/${deletingFund.value.code}`, { method: 'DELETE' })
    isDeleteModalOpen.value = false
    await refresh()
    toast.success(`基金 ${deletingFund.value.code} 及其所有关联数据已删除`)
  }
  catch (err: any) {
    toast.error(`删除失败: ${getErrorMessage(err, '未知错误')}`)
  }
  finally {
    isSubmitting.value = false
  }
}

// --- 工具函数 ---
// 涨跌幅着色
function changeColor(change: number | null): string {
  if (change === null || change === 0)
    return 'text-gray-500 dark:text-gray-400'
  return change > 0
    ? 'text-red-500'
    : 'text-green-500'
}

// 涨跌幅文本 (带正负号与%)
function changeText(change: number | null): string {
  if (change === null)
    return '-'
  const sign = change > 0
    ? '+'
    : ''
  return `${sign}${change.toFixed(2)}%`
}

// --- 导出 CSV ---
// CSV 字段转义：含逗号、引号或换行时用双引号包裹，内部引号翻倍
function escapeCsvField(value: string | number | null | undefined): string {
  if (value === null || value === undefined)
    return ''
  const str = String(value)
  if (/[",\n\r]/.test(str))
    return `"${str.replace(/"/g, '""')}"`
  return str
}

// 导出当前筛选后的基金列表为 CSV 文件
function exportFundsToCsv() {
  const rows = filteredFunds.value
  if (rows.length === 0) {
    toast.warning('没有可导出的基金数据')
    return
  }

  const headers = [
    '代码',
    '名称',
    '板块',
    '类型',
    '昨日净值',
    '估算涨跌(%)',
    '持仓人数',
    '关注人数',
  ]
  const lines = rows.map((f) => {
    const sectorLabel = f.sector
      ? (dictStore.getLabel(SECTOR_DICT_TYPE, f.sector) || f.sector)
      : ''
    const fundTypeLabel = f.fundType === 'qdii_lof'
      ? 'QDII/LOF'
      : '开放式'
    const change = f.percentageChange === null
      ? ''
      : f.percentageChange.toFixed(2)
    return [
      escapeCsvField(f.code),
      escapeCsvField(f.name),
      escapeCsvField(sectorLabel),
      escapeCsvField(fundTypeLabel),
      escapeCsvField(f.yesterdayNav),
      escapeCsvField(change),
      escapeCsvField(f.holderCount),
      escapeCsvField(f.watcherCount),
    ].join(',')
  })

  // 添加 UTF-8 BOM，确保 Excel 正确识别中文编码
  const csv = `\uFEFF${headers.join(',')}\n${lines.join('\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const date = new Date().toISOString().slice(0, 10)
  a.download = `基金列表_${date}.csv`
  document.body.appendChild(a)
  a.click()
  window.URL.revokeObjectURL(url)
  a.remove()
}
</script>

<template>
  <div>
    <PageHeader title="基金管理">
      <template #actions>
        <button class="btn btn-secondary" @click="exportFundsToCsv">
          <div i-carbon-download aria-hidden="true" />
          导出 CSV
        </button>
        <button class="btn" @click="openAddModal">
          <div i-carbon-add aria-hidden="true" />
          添加基金
        </button>
      </template>
    </PageHeader>

    <!-- 搜索与筛选 -->
    <div class="mb-4 flex flex-wrap gap-3 items-center">
      <div class="flex flex-1 min-w-[200px] items-center relative">
        <div i-carbon-search class="text-gray-400 ml-3 left-0 absolute" aria-hidden="true" />
        <input
          v-model="searchKeyword"
          type="search"
          placeholder="按代码或名称搜索..."
          aria-label="搜索基金"
          class="input-base pl-9"
        >
      </div>
      <div class="flex flex-wrap gap-2 items-center">
        <span class="text-sm text-gray-500 flex-shrink-0 whitespace-nowrap">类型</span>
        <SegmentedControl
          v-model="filterType"
          :options="fundTypeFilters"
          aria-label="基金类型筛选"
        />
      </div>
      <span class="text-sm text-gray-400">
        共 {{ filteredTotal }} 只
      </span>
    </div>

    <AsyncState
      :pending="pending"
      :error="error"
      :empty="(funds?.length ?? 0) === 0"
      empty-icon="i-carbon-currency"
      empty-message="暂无基金数据"
      @retry="refresh"
    >
      <EmptyState
        v-if="filteredFunds.length === 0"
        icon="i-carbon-search"
        message="没有符合条件的基金"
        description="换个关键词或筛选条件试试"
      />
      <template v-else>
        <TableShell>
          <table class="text-left min-w-220 w-full table-fixed">
            <thead class="border-b border-gray-200 bg-gray-50/50 dark:border-gray-700 dark:bg-gray-800">
              <tr>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 w-[18%] uppercase">
                  代码
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 w-[30%] uppercase">
                  名称
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 text-center w-[10%] uppercase">
                  类型
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 text-right w-[12%] uppercase">
                  昨日净值
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 text-right w-[12%] uppercase">
                  估算涨跌
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 text-center w-[10%] uppercase">
                  持仓/关注
                </th>
                <th class="text-xs text-gray-500 font-semibold px-4 py-3 text-right w-[8%] uppercase">
                  操作
                </th>
              </tr>
            </thead>

            <tbody class="bg-white divide-gray-100 divide-y dark:bg-gray-900 dark:divide-gray-800">
              <tr
                v-for="fund in pagedFunds"
                :key="fund.code"
                class="group transition-colors duration-150 hover:bg-gray-50/80 dark:hover:bg-gray-800/60"
              >
                <!-- 代码 -->
                <td class="px-4 py-3 align-middle">
                  <NuxtLink :to="`/fund/${fund.code}`" class="text-sm text-primary font-medium font-mono hover:underline">
                    {{ fund.code }}
                  </NuxtLink>
                </td>

                <!-- 名称 + 板块 -->
                <td class="px-4 py-3 align-middle">
                  <div class="flex flex-col gap-1 min-w-0">
                    <span class="text-sm text-gray-900 font-medium truncate dark:text-gray-100">
                      {{ fund.name }}
                    </span>
                    <span
                      v-if="fund.sector"
                      class="text-[10px] text-blue-700 px-1.5 py-0.5 rounded bg-blue-50 w-fit inline-block dark:text-blue-300 dark:bg-blue-900/30"
                    >
                      {{ dictStore.getLabel(SECTOR_DICT_TYPE, fund.sector) || fund.sector }}
                    </span>
                  </div>
                </td>

                <!-- 类型 -->
                <td class="px-4 py-3 text-center align-middle">
                  <span
                    class="text-[10px] px-1.5 py-0.5 border rounded"
                    :class="fund.fundType === 'qdii_lof'
                      ? 'border-amber-200 text-amber-700 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300'
                      : 'border-gray-200 text-gray-500 bg-gray-50 dark:border-gray-700 dark:bg-gray-800'"
                  >
                    {{ fund.fundType === 'qdii_lof' ? 'QDII/LOF' : '开放式' }}
                  </span>
                </td>

                <!-- 昨日净值 -->
                <td class="px-4 py-3 text-right align-middle">
                  <span class="text-sm text-gray-700 font-mono tabular-nums dark:text-gray-200">
                    {{ fund.yesterdayNav }}
                  </span>
                </td>

                <!-- 估算涨跌 -->
                <td class="px-4 py-3 text-right align-middle">
                  <span class="text-sm font-mono tabular-nums" :class="changeColor(fund.percentageChange)">
                    {{ changeText(fund.percentageChange) }}
                  </span>
                </td>

                <!-- 持仓/关注人数 -->
                <td class="px-4 py-3 text-center align-middle">
                  <div class="text-xs flex gap-1 justify-center">
                    <span class="text-blue-700 px-1.5 py-0.5 rounded bg-blue-50 dark:text-blue-300 dark:bg-blue-900/20" title="持仓人数">
                      持 {{ fund.holderCount }}
                    </span>
                    <span class="text-gray-500 px-1.5 py-0.5 rounded bg-gray-50 dark:text-gray-400 dark:bg-gray-800" title="关注人数">
                      关 {{ fund.watcherCount }}
                    </span>
                  </div>
                </td>

                <!-- 操作 -->
                <td class="px-4 py-3 text-right align-middle">
                  <div class="opacity-60 flex gap-1 transition-opacity justify-end group-hover:opacity-100">
                    <button
                      class="p-2 icon-btn hover:text-blue-600 hover:bg-blue-50 dark:hover:text-blue-400 dark:hover:bg-blue-900/30"
                      title="编辑基金"
                      @click="openEditModal(fund)"
                    >
                      <div i-carbon-edit class="text-lg" />
                    </button>
                    <button
                      class="p-2 icon-btn hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-900/30"
                      title="删除基金"
                      @click="openDeleteModal(fund)"
                    >
                      <div i-carbon-trash-can class="text-lg" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </TableShell>
        <PaginationBar
          v-model:current-page="currentPage"
          :total-pages="totalPages"
          :total="filteredTotal"
        />
      </template>
    </AsyncState>

    <!-- 新增基金 Modal -->
    <Modal v-model="isAddModalOpen" title="添加基金">
      <form @submit.prevent="handleAddFund">
        <div class="space-y-4">
          <p class="text-sm text-gray-500">
            输入6位基金代码，系统将自动从上游接口获取基金名称、净值、费率等信息。
          </p>
          <div>
            <label class="text-sm font-medium mb-1 block">基金代码</label>
            <input
              v-model="addForm.code"
              type="text"
              class="font-mono input-base"
              placeholder="如 110022"
              maxlength="6"
              required
              autofocus
            >
          </div>
        </div>
        <div class="mt-6 flex justify-end space-x-3">
          <button type="button" class="px-4 py-2 rounded-md bg-gray-100 dark:bg-gray-600" @click="isAddModalOpen = false">
            取消
          </button>
          <button type="submit" class="btn" :disabled="isSubmitting">
            {{ isSubmitting ? '获取中...' : '确认添加' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- 编辑基金 Modal -->
    <Modal v-model="isEditModalOpen" title="编辑基金信息">
      <form @submit.prevent="handleEditFund">
        <div class="space-y-4">
          <p class="text-sm text-gray-500">
            正在编辑：<span class="font-mono font-semibold">{{ editingFund?.code }}</span>
          </p>
          <div>
            <label class="text-sm font-medium mb-1 block">基金名称</label>
            <input
              v-model="editForm.name"
              type="text"
              class="input-base"
              required
            >
          </div>
          <div>
            <label class="text-sm font-medium mb-1 block">基金类型</label>
            <CustomSelect v-model="editForm.fundType" :options="fundTypeOptions" />
          </div>
          <div>
            <label class="text-sm font-medium mb-1 block">所属板块</label>
            <CustomSelect v-model="editForm.sector" :options="sectorOptions" />
          </div>
        </div>
        <div class="mt-6 pt-4 border-t flex justify-end space-x-3 dark:border-gray-700">
          <button type="button" class="px-4 py-2 rounded-md bg-gray-100 dark:bg-gray-600" @click="isEditModalOpen = false">
            取消
          </button>
          <button type="submit" class="btn" :disabled="isSubmitting">
            {{ isSubmitting ? '保存中...' : '保存修改' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- 删除基金 Modal (强制级联，需输入代码确认) -->
    <Modal v-model="isDeleteModalOpen" title="⚠️ 危险操作：删除基金">
      <form @submit.prevent="handleDeleteFund">
        <div class="space-y-4">
          <div class="text-sm text-red-800 p-3 rounded bg-red-50 space-y-1 dark:text-red-300 dark:bg-red-900/20">
            <p class="font-bold">
              即将删除基金：{{ deletingFund?.code }} {{ deletingFund?.name }}
            </p>
            <p>此操作将<strong>级联删除</strong>以下所有关联数据，且不可恢复：</p>
            <ul class="ml-4 list-disc">
              <li>所有用户的该基金持仓记录 ({{ deletingFund?.holderCount }} 人持仓, {{ deletingFund?.watcherCount }} 人关注)</li>
              <li>该基金的全部交易记录</li>
              <li>基金费率信息</li>
              <li>历史净值数据</li>
              <li>策略信号记录</li>
            </ul>
          </div>
          <div>
            <label class="text-sm font-medium mb-1 block">
              请输入基金代码 <span class="font-bold font-mono">{{ deletingFund?.code }}</span> 以确认删除
            </label>
            <input
              v-model="deleteConfirmCode"
              type="text"
              class="font-mono input-base"
              placeholder="输入基金代码确认"
              autofocus
            >
          </div>
        </div>
        <div class="mt-6 pt-4 border-t flex justify-end space-x-3 dark:border-gray-700">
          <button type="button" class="px-4 py-2 rounded-md bg-gray-100 dark:bg-gray-600" @click="isDeleteModalOpen = false">
            取消
          </button>
          <button
            type="submit"
            class="btn text-white bg-red-600 hover:bg-red-700"
            :disabled="!deletingFund || deleteConfirmCode.trim() !== deletingFund.code || isSubmitting"
          >
            {{ isSubmitting ? '删除中...' : '确认删除' }}
          </button>
        </div>
      </form>
    </Modal>
  </div>
</template>
