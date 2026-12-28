import { HTTPError } from 'nitro/h3'
import { getUserFromEvent } from '~~/server/utils/auth'
// server/routes/api/leaderboard/[userId].get.ts

export default defineHandler(async (event) => {
  const viewer = getUserFromEvent(event)
  const userId = getRouterParam(event, 'userId')
  if (!userId) {
    throw new HTTPError({
      status: 400,
      statusText: '需要提供用户 ID。',
    })
  }
  const targetUserId = Number(userId)
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    throw new HTTPError({
      status: 400,
      statusText: '用户 ID 不合法。',
    })
  }

  try {
    const data = await getUserHoldingsAndSummary(targetUserId)
    // 手动录入的累计亏损(含历史)属于个人财务隐私：仅本人或管理员可见
    const canViewPrivate = viewer.role === 'admin' || viewer.id === targetUserId
    if (canViewPrivate)
      return data

    const summary: Record<string, unknown> = { ...data.summary }
    delete summary.historicalLoss
    delete summary.currentLoss
    delete summary.cumulativeLoss
    return { ...data, summary }
  }
  catch (error) {
    console.error(`获取用户 ${userId} 的持仓详情时出错:`, error)
    throw new HTTPError({
      status: 500,
      statusText: '获取持仓详情失败。',
    })
  }
})
