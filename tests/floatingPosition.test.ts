import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFloatingPosition } from '../app/composables/useFloatingPosition'

function makeEvent(rect: Partial<DOMRect>) {
  return {
    currentTarget: {
      getBoundingClientRect: () => ({
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
        ...rect,
      }),
    },
  } as unknown as MouseEvent
}

describe('useFloatingPosition', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('右对齐浮层：右缘贴合触发元素，并计算下方位置', () => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 })
    const { visible, style, show, hide } = useFloatingPosition({ width: 240, height: 260, align: 'right' })
    show(makeEvent({
      left: 800,
      right: 950,
      top: 100,
      bottom: 130,
    }))
    expect(visible.value).toBe(true)
    expect(style.value).toEqual({ top: '138px', left: '710px' })
    hide()
    expect(visible.value).toBe(false)
  })

  it('下方空间不足且上方充足时翻转到上方', () => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 })
    const { style, show } = useFloatingPosition({ width: 240, height: 260, align: 'right' })
    show(makeEvent({
      left: 800,
      right: 950,
      top: 700,
      bottom: 780,
    }))
    expect(style.value.top).toBe('432px')
  })

  it('左侧对齐并夹取在视口内（右侧溢出时向左收拢）', () => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 })
    const { style, show } = useFloatingPosition({ width: 270, height: 180, align: 'left' })
    show(makeEvent({
      left: 900,
      right: 950,
      top: 100,
      bottom: 120,
    }))
    expect(style.value).toEqual({ top: '128px', left: '722px' })
  })

  it('无 currentTarget 时不显示', () => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 })
    const { visible, show } = useFloatingPosition({ width: 100, height: 100 })
    show({ currentTarget: null } as unknown as MouseEvent)
    expect(visible.value).toBe(false)
  })
})
