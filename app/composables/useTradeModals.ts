import type { Holding } from '~/types/holding'

/**
 * 基金买入/卖出/转换 模态框编排（首页持仓列表与基金详情页共用）：
 * 目标持仓、可用份额计算、提交中状态、提交与关闭。
 */
export interface UseTradeModalsOptions {
  /** 提交成功后的回调（例如刷新首页持仓/今日操作） */
  onSuccess?: () => void | Promise<void>
}

export function useTradeModals(options: UseTradeModalsOptions = {}) {
  const holdingStore = useHoldingStore()
  const toast = useToast()

  const isTradeModalOpen = ref(false)
  const isConvertModalOpen = ref(false)
  const isTradeSubmitting = ref(false)
  const isConvertSubmitting = ref(false)
  const tradeTarget = ref<Holding | null>(null)
  const tradeType = ref<'buy' | 'sell'>('buy')
  const availableShares = ref(0)
  const tradeTargetTransactions = ref<any[]>([])

  // 可用份额 = 持有份额 - 待确认的卖出/转出冻结份额
  function calculateAvailableShares(holding: Holding) {
    const currentShares = holding.shares || 0
    if (!holding.pendingTransactions)
      return currentShares
    const frozenShares = holding.pendingTransactions
      .filter(t => t.type === 'sell' || t.type === 'convert_out')
      .reduce((sum, t) => sum + (Number(t.orderShares) || 0), 0)
    return Math.max(0, currentShares - frozenShares)
  }

  function openTradeModal(holding: Holding, type: 'buy' | 'sell' | 'convert') {
    tradeTarget.value = holding
    availableShares.value = calculateAvailableShares(holding)
    tradeTargetTransactions.value = holding.recentTransactions || []

    if (type === 'convert') {
      isConvertModalOpen.value = true
    }
    else {
      tradeType.value = type
      isTradeModalOpen.value = true
    }
  }

  // 处理转换提交
  async function handleConvertSubmit(payload: any) {
    isConvertSubmitting.value = true
    try {
      await holdingStore.submitConversion(payload)
      isConvertModalOpen.value = false
      toast.success('转换申请已提交，将在卖出确认后自动处理买入')
      await options.onSuccess?.()
    }
    catch (e) {
      console.error(e)
    }
    finally {
      isConvertSubmitting.value = false
    }
  }

  async function handleTradeSubmit(payload: any) {
    isTradeSubmitting.value = true
    try {
      await holdingStore.submitTrade(payload)
      isTradeModalOpen.value = false
      toast.success('交易请求已记录，将在下一交易日净值更新后生效')
      await options.onSuccess?.()
    }
    catch (e) {
      console.error(e)
    }
    finally {
      isTradeSubmitting.value = false
    }
  }

  return {
    isTradeModalOpen,
    isConvertModalOpen,
    isTradeSubmitting,
    isConvertSubmitting,
    tradeTarget,
    tradeType,
    availableShares,
    tradeTargetTransactions,
    openTradeModal,
    handleConvertSubmit,
    handleTradeSubmit,
  }
}
