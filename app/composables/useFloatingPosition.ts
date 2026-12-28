import { ref } from 'vue'

/**
 * 计算 fixed 浮层相对触发元素的位置（Teleport 到 body 的 tooltip 用）。
 * - 垂直：默认在触发元素下方；下方空间不足且上方充足时翻转到上方。
 * - 水平：align='left' 时左缘对齐触发元素；align='right' 时右缘对齐；并夹在视口内。
 */
export interface FloatingPositionOptions {
  /** 浮层宽度(px) */
  width: number
  /** 浮层预估高度(px)，用于上下翻转判断 */
  height: number
  /** 与触发元素的间距(px)，默认 8 */
  gap?: number
  /** 水平对齐方式，默认 left */
  align?: 'left' | 'right'
}

export function useFloatingPosition(options: FloatingPositionOptions) {
  const { width, height, gap = 8, align = 'left' } = options
  const visible = ref(false)
  const style = ref<Record<string, string>>({ top: '0px', left: '0px' })

  function show(event: MouseEvent) {
    const target = event.currentTarget as HTMLElement | null
    if (!target)
      return
    const rect = target.getBoundingClientRect()

    let top = rect.bottom + gap
    if (window.innerHeight - rect.bottom < height && rect.top > height)
      top = rect.top - height - gap

    const preferredLeft = align === 'right'
      ? rect.right - width
      : rect.left
    const left = Math.min(
      Math.max(preferredLeft, gap),
      Math.max(gap, window.innerWidth - width - gap),
    )

    style.value = { top: `${top}px`, left: `${left}px` }
    visible.value = true
  }

  function hide() {
    visible.value = false
  }

  return { visible, style, show, hide }
}
