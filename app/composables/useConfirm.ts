import { reactive } from 'vue'

export interface ConfirmOptions {
  /** 弹窗标题 */
  title?: string
  /** 主体说明 */
  message: string
  /** 红色影响列表 */
  impacts?: string[]
  /** 需用户输入一致文本才可确认 */
  confirmText?: string
  /** 确认按钮文案 */
  confirmLabel?: string
}

interface ConfirmState {
  open: boolean
  title: string
  message: string
  impacts: string[]
  confirmText?: string
  confirmLabel: string
}

// 模块级单例状态：任意组件/composable 调用 confirm() 都交给全局 ConfirmHost 渲染
const state = reactive<ConfirmState>({
  open: false,
  title: '请确认',
  message: '',
  impacts: [],
  confirmText: undefined,
  confirmLabel: '确认',
})

let resolver: ((value: boolean) => void) | null = null

/**
 * 全站统一确认框(替代原生 confirm)。
 * @example
 * const { confirm } = useConfirm()
 * if (!(await confirm({ title: '删除基金', message: '删除后不可恢复，是否继续？' }))) return
 */
export function useConfirm() {
  function confirm(options: string | ConfirmOptions): Promise<boolean> {
    // 若已有未决确认框，先按取消处理，避免 Promise 悬空
    resolver?.(false)
    const opts = typeof options === 'string'
      ? { message: options }
      : options
    state.title = opts.title ?? '请确认'
    state.message = opts.message
    state.impacts = opts.impacts ?? []
    state.confirmText = opts.confirmText
    state.confirmLabel = opts.confirmLabel ?? '确认'
    state.open = true
    return new Promise<boolean>((resolve) => {
      resolver = resolve
    })
  }

  function settle(value: boolean) {
    if (!state.open && !resolver)
      return
    state.open = false
    const resolve = resolver
    resolver = null
    resolve?.(value)
  }

  return { state, confirm, settle }
}
