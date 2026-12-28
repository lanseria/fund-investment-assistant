// server/routes/api/transactions/daily.get.ts
import BigNumber from 'bignumber.js' //
import { desc, eq } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { funds, fundTransactions } from '~~/server/database/schemas'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'

export default defineHandler(async (event) => {
  // 验证用户已登录
  const viewer = getUserFromEvent(event)

  const query = getQuery(event)
  const dateStr = query.date as string

  if (!dateStr) {
    throw new HTTPError({ status: 400, statusText: 'Date is required (YYYY-MM-DD)' })
  }

  const db = useDb()

  // 1. 获取所有用户 (按用户名排序)，包括可用现金
  const allUsers = await db.query.users.findMany({
    orderBy: (users, { asc }) => [
      asc(users.username),
    ],
    columns: {
      id: true,
      username: true,
      aiMode: true,
      availableCash: true, //  获取现金余额
      aiSystemPrompt: true, // 添加获取系统提示词
      aiOperating: true, //  AI 账号是否正在执行操作
    },
  })

  // 2.  获取所有持仓数据以计算实时资产和收益率
  const allHoldings = await db.query.holdings.findMany({
    with: {
      fund: true,
    },
  })

  // 3.  计算每个用户的资产统计信息
  const userStatsMap = new Map<number, { fundValue: number, totalCost: number }>()

  for (const h of allHoldings) {
    if (!h.fund || !h.shares)
      continue

    // 优先使用今日实时估值，否则使用昨日净值
    const price = h.fund.todayEstimateNav
      ? Number(h.fund.todayEstimateNav)
      : Number(h.fund.yesterdayNav)
    const shares = new BigNumber(h.shares)
    const costPrice = new BigNumber(h.costPrice || 0)

    const marketValue = shares.multipliedBy(price)
    const costValue = shares.multipliedBy(costPrice)

    const stats = userStatsMap.get(h.userId) || { fundValue: 0, totalCost: 0 }
    stats.fundValue += marketValue.toNumber()
    stats.totalCost += costValue.toNumber()
    userStatsMap.set(h.userId, stats)
  }

  // 4. 查询指定日期的所有交易 (增加 sector 字段)
  const transactions = await db.select({
    id: fundTransactions.id,
    userId: fundTransactions.userId,
    type: fundTransactions.type,
    status: fundTransactions.status,
    fundCode: fundTransactions.fundCode,
    fundName: funds.name,
    fundSector: funds.sector, //  板块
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
    .where(eq(fundTransactions.orderDate, dateStr))
    .orderBy(desc(fundTransactions.createdAt))

  // 5. 组合数据
  // 普通用户只能看到自己的每日操作；管理员可查看全站（现金/AI 提示词仅本人或管理员可见）
  const visibleUsers = viewer.role === 'admin'
    ? allUsers
    : allUsers.filter(u => u.id === viewer.id)
  const result = visibleUsers.map((user) => {
    const userTxs = transactions.filter(tx => tx.userId === user.id)
    const stats = userStatsMap.get(user.id) || { fundValue: 0, totalCost: 0 }
    const cash = Number(user.availableCash || 0)
    const totalAssets = cash + stats.fundValue

    // 将具体的交易列表转换为统计数据
    const counts = {
      total: userTxs.length,
      buy: userTxs.filter(t => t.type === 'buy').length,
      sell: userTxs.filter(t => t.type === 'sell').length,
      convert_in: userTxs.filter(t => t.type === 'convert_in').length,
      convert_out: userTxs.filter(t => t.type === 'convert_out').length,
      draft: userTxs.filter(t => t.status === 'draft').length,
      pending: userTxs.filter(t => t.status === 'pending').length,
      failed: userTxs.filter(t => t.status === 'failed').length,
      confirmed: userTxs.filter(t => t.status === 'confirmed').length,
    }

    return {
      user: {
        ...user,
        stats: {
          cash,
          fundValue: stats.fundValue,
          totalAssets,
        },
      },
      counts, // 使用 counts 替代 txs
      loading: user.aiOperating ?? false,
    }
  })

  // 排序：有交易的在前，无交易的在后
  return result.sort((a, b) => {
    const countA = a.counts.total
    const countB = b.counts.total
    if (countA > 0 && countB === 0)
      return -1
    if (countA === 0 && countB > 0)
      return 1
    return 0
  })
})
