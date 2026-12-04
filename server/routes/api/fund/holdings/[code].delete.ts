import { HTTPError } from 'nitro/h3'
// server/routes/api/fund/holdings/[code].delete.ts
import { getUserFromEvent } from '~~/server/utils/auth'

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event) // [NEW] 获取用户
  const code = getRouterParam(event, 'code')
  if (!code)
    throw new HTTPError({ status: 400, statusText: '需要提供基金代码。' })

  try {
    // [REFACTOR] 调用新的 deleteHolding，并传入 userId
    await deleteHolding(user.id, code)
    event.res.status = 204 // No Content
  }
  catch (error) {
    if (error instanceof HoldingNotFoundError)
      throw new HTTPError({ status: 404, statusText: error.message })

    console.error(`删除基金 ${code} 时出错:`, error)
    throw new HTTPError({ status: 500, statusText: '服务器内部错误' })
  }
})
