import { and, desc, eq } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { funds, fundTransactions, users } from '~~/server/database/schemas'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'

export default defineHandler(async (event) => {
  const viewer = getUserFromEvent(event) // 验证登录状态

  const dateStr = getRouterParam(event, 'date')
  const userIdStr = getRouterParam(event, 'userId')

  if (!dateStr || !userIdStr) {
    throw new HTTPError({ status: 400, statusText: 'Missing date or userId' })
  }

  const userId = Number(userIdStr)
  if (!Number.isInteger(userId) || userId <= 0)
    throw new HTTPError({ status: 400, statusText: 'Invalid userId' })

  // 每日操作明细包含可用现金/AI 提示词等，仅本人或管理员可查看
  if (viewer.role !== 'admin' && viewer.id !== userId)
    throw new HTTPError({ status: 403, statusText: '无权查看其他用户的操作记录' })

  const db = useDb()

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: {
      id: true,
      username: true,
      aiMode: true,
      aiSystemPrompt: true,
      aiOperating: true,
    },
  })

  if (!user)
    throw new HTTPError({ status: 404, statusText: 'User not found' })

  const txs = await db.select({
    id: fundTransactions.id,
    userId: fundTransactions.userId,
    type: fundTransactions.type,
    status: fundTransactions.status,
    fundCode: fundTransactions.fundCode,
    fundName: funds.name,
    fundSector: funds.sector,
    orderAmount: fundTransactions.orderAmount,
    orderShares: fundTransactions.orderShares,
    confirmedAmount: fundTransactions.confirmedAmount,
    confirmedShares: fundTransactions.confirmedShares,
    confirmedNav: fundTransactions.confirmedNav,
    createdAt: fundTransactions.createdAt,
    note: fundTransactions.note,
  })
    .from(fundTransactions)
    .leftJoin(funds, eq(fundTransactions.fundCode, funds.code))
    .where(and(
      eq(fundTransactions.orderDate, dateStr),
      eq(fundTransactions.userId, userId),
    ))
    .orderBy(desc(fundTransactions.createdAt))

  return { user, txs }
})
