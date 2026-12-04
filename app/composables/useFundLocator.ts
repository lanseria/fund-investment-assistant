/**
 * 定位页面上持仓列表中的基金行：平滑滚动到对应行并做主题色高亮脉冲。
 * 依赖 HoldingListRow <tr> 上的 data-fund-code 锚点。
 */
export function useFundLocator() {
  /** 高亮脉冲时长 (ms) */
  const HIGHLIGHT_DURATION = 2200

  /**
   * 定位基金行。找到并触发滚动/高亮返回 true；页面上不存在该基金行（如未渲染）返回 false。
   */
  function locateFund(code: string): boolean {
    const row = document.querySelector<HTMLElement>(`tr[data-fund-code="${CSS.escape(code)}"]`)
    if (!row)
      return false

    row.scrollIntoView({ behavior: 'smooth', block: 'center' })

    // 主题色高亮脉冲：用 WAAPI 免全局 CSS；color-mix 跟随主题色与深色模式自动适配
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--theme-primary').trim() || '#6366f1'
    row.animate(
      [
        { backgroundColor: 'transparent' },
        { backgroundColor: `color-mix(in srgb, ${primary} 22%, transparent)`, offset: 0.25 },
        { backgroundColor: `color-mix(in srgb, ${primary} 22%, transparent)`, offset: 0.7 },
        { backgroundColor: 'transparent' },
      ],
      { duration: HIGHLIGHT_DURATION, easing: 'ease-in-out' },
    )
    return true
  }

  return { locateFund }
}
