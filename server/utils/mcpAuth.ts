import { useRequest } from 'nitro/context'

/**
 * Nitro v3: MCP 工具的 handler 没有 event 形参。
 * 通过 nitro 的 async context (experimental.asyncContext) 获取当前请求的鉴权信息，
 * 该字段由 server/mcp/index.ts 的 middleware 写入 event.context (与 request.context 同源)。
 * 取代 nitro v2 的 useEvent() (v3 中已移入 nitroLegacy)。
 */
export function useMcpUserId(): number | undefined {
  const context = useRequest().context
  return context?.userId as number | undefined
}
