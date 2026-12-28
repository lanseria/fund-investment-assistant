import { describe, expect, it } from 'vitest'
import { withTaskLock } from '../server/utils/taskLock'

describe('withTaskLock', () => {
  it('同一任务并发触发时只有一个执行，其余返回 onBusy', async () => {
    let runs = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const task = () => withTaskLock(
      'test:mutex',
      60,
      async () => {
        runs++
        await gate
        return { processed: 1 }
      },
      () => ({ processed: 0, busy: true }),
    )

    const first = task()
    const second = await task()
    expect(second).toEqual({ processed: 0, busy: true })
    release()
    const firstResult = await first
    expect(firstResult).toEqual({ processed: 1 })
    expect(runs).toBe(1)

    // 锁释放后可再次执行
    const third = await task()
    expect(third).toEqual({ processed: 1 })
    expect(runs).toBe(2)
  })

  it('任务抛错时也会释放锁', async () => {
    await expect(withTaskLock(
      'test:throw',
      60,
      async () => {
        throw new Error('boom')
      },
      () => 'busy',
    )).rejects.toThrow('boom')

    const ok = await withTaskLock('test:throw', 60, async () => 'ok', () => 'busy')
    expect(ok).toBe('ok')
  })
})
