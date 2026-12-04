// server/routes/api/fund/utils/export.get.ts
import { getUserFromEvent } from '~~/server/utils/auth'

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event) // [NEW] 获取用户
  // [REFACTOR] 调用新的导出函数，并传入 userId
  const data = await exportHoldingsData(user.id)
  // h3 v2: 直接在 event.res.headers (web 标准 Headers) 上设置响应头
  event.res.headers.set('Content-Type', 'application/json')
  event.res.headers.set('Content-Disposition', `attachment; filename="fund_holdings_export_${user.username}.json"`)
  return data
})
