import { describe, expect, it } from 'vitest'
import { useConfirm } from '../app/composables/useConfirm'
import { getErrorMessage } from '../app/utils/api'

describe('getErrorMessage', () => {
  it('优先取 statusMessage', () => {
    expect(getErrorMessage({
      data: { statusMessage: '参数错误' },
      message: 'boom',
    })).toBe('参数错误')
  })

  it('兼容 data.message / response._data / 原生 Error', () => {
    expect(getErrorMessage({
      data: { message: '业务失败' },
    })).toBe('业务失败')
    expect(getErrorMessage({
      response: {
        _data: { statusMessage: '响应错误' },
      },
    })).toBe('响应错误')
    expect(getErrorMessage(new Error('网络错误'))).toBe('网络错误')
  })

  it('取不到时返回 fallback', () => {
    expect(getErrorMessage(null, '操作失败')).toBe('操作失败')
    expect(getErrorMessage({}, '未知错误')).toBe('未知错误')
  })
})

describe('useConfirm', () => {
  it('确认后 resolve(true) 并关闭', async () => {
    const { state, confirm, settle } = useConfirm()
    const pending = confirm({ title: '删除', message: '确认删除？', confirmLabel: '删除' })
    expect(state.open).toBe(true)
    expect(state.title).toBe('删除')
    expect(state.confirmLabel).toBe('删除')
    settle(true)
    await expect(pending).resolves.toBe(true)
    expect(state.open).toBe(false)
  })

  it('取消后 resolve(false)', async () => {
    const { state, confirm, settle } = useConfirm()
    const pending = confirm('确定继续吗？')
    expect(state.message).toBe('确定继续吗？')
    settle(false)
    await expect(pending).resolves.toBe(false)
    expect(state.open).toBe(false)
  })

  it('递归确认时旧的未决 Promise 按取消处理', async () => {
    const { confirm, settle } = useConfirm()
    const first = confirm('第一次确认')
    const second = confirm('第二次确认')
    await expect(first).resolves.toBe(false)
    settle(true)
    await expect(second).resolves.toBe(true)
  })
})
