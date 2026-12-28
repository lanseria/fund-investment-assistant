import { normalizeApiError } from '~~/server/utils/apiError'

/**
 * Nitro 全局错误处理器（配置在 nuxt.config.ts 的 nitro.errorHandler）。
 * - 校验错误 → 400 + issues
 * - 业务 HTTPError → 保持状态码并补齐统一字段
 * - 未知错误 → 500 通用文案（详情只写服务端日志）
 */
export default async function errorHandler(error: any, event?: any) {
  const { status, body } = normalizeApiError(error)
  if (status >= 500) {
    const path = event?.url?.pathname ?? event?.path ?? ''
    console.error(`[API Error] ${status} ${path}`, error)
  }
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-cache',
    },
  })
}
