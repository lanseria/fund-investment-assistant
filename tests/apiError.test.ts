import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { normalizeApiError } from '../server/utils/apiError'

describe('normalizeApiError', () => {
  it('zodError → 400，并带字段级 issues', () => {
    const schema = z.object({
      cumulativeLoss: z.number(),
      name: z.string().min(2),
    })
    const result = schema.safeParse({ cumulativeLoss: 'abc', name: 'a' })
    expect(result.success).toBe(false)
    const normalized = normalizeApiError(result.error)
    expect(normalized.status).toBe(400)
    expect(normalized.body.error).toBe(true)
    expect(normalized.body.statusText).toBe('请求参数不合法')
    expect(normalized.body.issues?.length).toBeGreaterThan(0)
    expect(normalized.body.issues?.[0]?.path).toBe('cumulativeLoss')
    expect(normalized.body.statusMessage).toContain('cumulativeLoss')

    // Nitro 可能把 ZodError 包进带 cause 的 HTTPError
    const wrapped = normalizeApiError({ status: 500, unhandled: true, cause: result.error })
    expect(wrapped.status).toBe(400)
    expect(wrapped.body.issues?.length).toBeGreaterThan(0)
  })

  it('hTTPError 4xx 保留状态码与业务文案并补齐统一字段', () => {
    const normalized = normalizeApiError({ status: 401, statusText: '用户名或密码错误。' })
    expect(normalized).toEqual({
      status: 401,
      body: {
        error: true,
        status: 401,
        statusText: '用户名或密码错误。',
        statusMessage: '用户名或密码错误。',
        message: '用户名或密码错误。',
        statusCode: 401,
      },
    })
  })

  it('hTTPError 5xx 脱敏为通用文案', () => {
    const normalized = normalizeApiError({ status: 500, statusText: '数据库连接串泄露 password=xxx' })
    expect(normalized.status).toBe(500)
    expect(normalized.body.statusMessage).toBe('服务器内部错误')
    expect(JSON.stringify(normalized.body)).not.toContain('password')
  })

  it('未知异常 → 500 通用文案，不泄漏内部信息', () => {
    const normalized = normalizeApiError(new Error('secret internal detail'))
    expect(normalized.status).toBe(500)
    expect(normalized.body.statusMessage).toBe('服务器内部错误')
    expect(JSON.stringify(normalized.body)).not.toContain('secret')
  })

  it('保留业务 data 字段', () => {
    const normalized = normalizeApiError({
      status: 404,
      statusText: '未找到',
      data: { detail: 'x' },
    })
    expect(normalized.body.data).toEqual({ detail: 'x' })
  })
})
