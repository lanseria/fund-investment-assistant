// server/routes/api/auth/logout.post.ts
import { clearAuthCookies } from '~~/server/utils/session'

export default defineEventHandler((event) => {
  // 清除本项目的认证 Cookie (名称带 fund- 前缀, 不影响同主机的其他项目)
  clearAuthCookies(event)

  setResponseStatus(event, 204) // No Content
  return {}
})
