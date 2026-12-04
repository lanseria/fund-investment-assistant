// server/routes/api/fund/holdings/[code]/clear-position.post.ts

import { HTTPError } from 'nitro/h3'
import { getUserFromEvent } from '~~/server/utils/auth'

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event)
  const code = getRouterParam(event, 'code')
  if (!code)
    throw new HTTPError({ status: 400, statusText: '需要提供基金代码。' })

  try {
    await clearHoldingPosition(user.id, code)
    return { message: `基金 ${code} 已成功清仓，转为仅关注状态。` }
  }
  catch (error) {
    if (error instanceof HoldingNotFoundError)
      throw new HTTPError({ status: 404, statusText: error.message })

    console.error(`清仓基金 ${code} 时出错:`, error)
    throw new HTTPError({ status: 500, statusText: '服务器内部错误' })
  }
})
