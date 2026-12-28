import { ZodError } from 'zod'

/**
 * API 统一错误响应。
 * 所有错误都归一为同一组字段(error/status/statusText/statusMessage/message/statusCode)，
 * 前端可以统一读取 statusMessage；校验错误额外带 issues。
 */
export interface ApiErrorPayload {
  error: true
  status: number
  statusText: string
  statusMessage: string
  message: string
  statusCode: number
  issues?: { path: string, message: string }[]
  data?: unknown
}

function isZodError(error: unknown): error is ZodError {
  const e = error as any
  return error instanceof ZodError || e?.name === 'ZodError' || Array.isArray(e?.issues)
}

/**
 * 将任意错误归一为 HTTP 状态码 + 安全响应体：
 * - ZodError → 400，附带字段级 issues（不包含用户输入原文）
 * - HTTPError 4xx → 保留状态码与业务文案，统一字段
 * - HTTPError 5xx / 未处理异常 → 500，统一返回通用文案，不泄漏内部错误信息
 */
export function normalizeApiError(error: unknown): { status: number, body: ApiErrorPayload } {
  // Nitro/h3 可能把路由内抛出的 ZodError 包进带 cause 的 HTTPError，这里同时检查 cause
  const zodError: ZodError | null = isZodError(error)
    ? error
    : isZodError((error as any)?.cause)
      ? (error as any).cause
      : null
  if (zodError) {
    const issues = (zodError.issues ?? []).slice(0, 10).map(issue => ({
      path: Array.isArray(issue.path)
        ? issue.path.join('.')
        : '',
      message: String(issue.message ?? ''),
    }))
    const first = issues[0]
    const detail = first
      ? (first.path
          ? `${first.path}: ${first.message}`
          : first.message)
      : '请求参数不合法'
    return {
      status: 400,
      body: {
        error: true,
        status: 400,
        statusText: '请求参数不合法',
        statusMessage: detail || '请求参数不合法',
        message: detail || '请求参数不合法',
        statusCode: 400,
        issues,
      },
    }
  }

  const e = error as any
  const isHttpError = typeof e?.status === 'number' || typeof e?.statusCode === 'number'
  const unhandled = e?.unhandled ?? !isHttpError
  const status = unhandled
    ? 500
    : Number(e?.status ?? e?.statusCode ?? 500)

  // 未处理异常或 5xx：统一脱敏，具体原因只由服务端日志记录
  if (unhandled || status >= 500) {
    return {
      status: unhandled ? 500 : status,
      body: {
        error: true,
        status: unhandled ? 500 : status,
        statusText: '服务器内部错误',
        statusMessage: '服务器内部错误',
        message: '服务器内部错误',
        statusCode: unhandled ? 500 : status,
      },
    }
  }

  const text = String(e?.statusText || e?.statusMessage || e?.message || '请求失败')
  const body: ApiErrorPayload = {
    error: true,
    status,
    statusText: text,
    statusMessage: text,
    message: text,
    statusCode: status,
  }
  // 仅保留显式业务数据（如 dev/init-admin 的 data.detail）；避免 undefined 键
  if (e?.data !== undefined)
    body.data = e.data
  return { status, body }
}
