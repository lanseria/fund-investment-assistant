import type { LeaderboardPeriod, LeaderboardUser } from '~/types/leaderboard'
import BigNumber from 'bignumber.js'
import { format, isSameDay, startOfMonth, startOfWeek, startOfYear } from 'date-fns'
import { eq, ne, sql } from 'drizzle-orm'
import { funds, fundTransactions, holdings, navHistory, users } from '~~/server/database/schemas'
import { useDb } from '~~/server/utils/db'

/**
 * 获取排行榜数据
 * @param period 时间周期: '1d' (日), '1w' (周), '1m' (月), '1y' (年)
 * @param options 附加选项
 * @param options.aiOnly 仅展示 AI 账号 (aiMode != 'off')，空仓的 AI 账号也会计入
 */
export async function getLeaderboardData(period: LeaderboardPeriod = '1d', options: { aiOnly?: boolean } = {}): Promise<LeaderboardUser[]> {
  const db = useDb()

  // 1. 获取所有用户的持仓数据 + 用户的可用现金
  const allHoldings = await db
    .select({
      userId: holdings.userId,
      username: users.username,
      aiMode: users.aiMode,
      aiOperating: users.aiOperating,
      aiSystemPrompt: users.aiSystemPrompt,
      userCash: users.availableCash,
      fundCode: holdings.fundCode,
      shares: holdings.shares,
      costPrice: holdings.costPrice,
      // 基金实时数据
      fundName: funds.name,
      yesterdayNav: funds.yesterdayNav,
      todayEstimateNav: funds.todayEstimateNav,
      todayEstimateUpdateTime: funds.todayEstimateUpdateTime,
    })
    .from(holdings)
    .innerJoin(users, sql`${holdings.userId} = ${users.id}`)
    .innerJoin(funds, sql`${holdings.fundCode} = ${funds.code}`)

  if (allHoldings.length === 0)
    return []

  // 2. 准备历史净值数据 (用于计算区间收益)
  const startNavMap = new Map<string, number>()

  if (period !== '1d') {
    let startDate = new Date()
    if (period === '1w')
      startDate = startOfWeek(startDate)
    else if (period === '1m')
      startDate = startOfMonth(startDate)
    else if (period === '1y')
      startDate = startOfYear(startDate)

    const targetDateStr = format(startDate, 'yyyy-MM-dd')
    const fundCodes = [
      ...new Set(allHoldings.map(h => h.fundCode)),
    ]

    if (fundCodes.length > 0) {
      // 使用 Postgres 的 DISTINCT ON 获取每个基金在 targetDate 之前(或当天) 的最近一条净值
      const historyQuery = sql`
        SELECT DISTINCT ON (code) code, nav
        FROM ${navHistory}
        WHERE nav_date <= ${targetDateStr}
        AND code IN ${fundCodes}
        ORDER BY code, nav_date DESC
      `
      const historyResults = await db.execute(historyQuery)
      for (const row of historyResults.rows) {
        startNavMap.set(String(row.code), Number(row.nav))
      }
    }
  }

  // 3. 准备当天的交易统计
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const todayTxs = await db.select({
    userId: fundTransactions.userId,
    type: fundTransactions.type,
    status: fundTransactions.status,
  }).from(fundTransactions).where(eq(fundTransactions.orderDate, todayStr))

  const userCountsMap = new Map<number, NonNullable<LeaderboardUser['todayCounts']>>()
  for (const tx of todayTxs) {
    if (!userCountsMap.has(tx.userId)) {
      userCountsMap.set(tx.userId, {
        total: 0,
        buy: 0,
        sell: 0,
        convert_in: 0,
        convert_out: 0,
        pending: 0,
        draft: 0,
      })
    }
    const counts = userCountsMap.get(tx.userId)!
    counts.total++
    if (tx.type === 'buy')
      counts.buy++
    else if (tx.type === 'sell')
      counts.sell++
    else if (tx.type === 'convert_in')
      counts.convert_in++
    else if (tx.type === 'convert_out')
      counts.convert_out++

    if (tx.status === 'pending')
      counts.pending++
    else if (tx.status === 'draft')
      counts.draft++
  }

  // 4. 计算每个用户的资产状况
  const userMap = new Map<number, LeaderboardUser>()
  const userCostMap = new Map<number, number>()

  for (const h of allHoldings) {
    if (!userMap.has(h.userId)) {
      userMap.set(h.userId, {
        id: h.userId,
        rank: 0,
        username: h.username,
        aiMode: h.aiMode,
        aiOperating: h.aiOperating,
        aiSystemPrompt: h.aiSystemPrompt,
        // 初始化现金 (从第一条记录获取即可，因为同一用户的 userCash 是一样的)
        cash: Number(h.userCash || 0),
        fundValue: 0,
        totalAssets: 0, // 稍后计算
        periodProfit: 0,
        periodProfitRate: 0,
        holdingCount: 0,
      })
    }

    const user = userMap.get(h.userId)!
    const shares = new BigNumber(h.shares || 0)
    const costPrice = new BigNumber(h.costPrice || 0)

    // 累加计算用户的总投资持仓成本
    userCostMap.set(h.userId, (userCostMap.get(h.userId) || 0) + shares.multipliedBy(costPrice).toNumber())

    // A. 计算当前市值 (Live Value)
    const yesterdayNav = Number(h.yesterdayNav)
    // 判断估值是否为今日更新
    const estimateIsFresh = h.todayEstimateUpdateTime
      ? isSameDay(h.todayEstimateUpdateTime, new Date())
      : false
    // 仅在估值新鲜时使用今日估值，否则回退到昨日净值
    const currentPrice = h.todayEstimateNav && estimateIsFresh
      ? Number(h.todayEstimateNav)
      : yesterdayNav
    const holdingValue = shares.multipliedBy(currentPrice).toNumber()

    user.fundValue += holdingValue
    user.holdingCount += 1

    // B. 计算区间收益 (Profit)
    let startPrice = 0
    if (period === '1d') {
      // 日榜：估值过期的基金不计入今日收益（收益为0）
      if (!estimateIsFresh) {
        // 不累加 profit，直接 continue
        continue
      }
      startPrice = yesterdayNav
    }
    else {
      // 如果找不到历史净值（如新发基金），则假设期初=当前（收益为0）
      startPrice = startNavMap.get(h.fundCode) || currentPrice
    }

    const profit = shares.multipliedBy(currentPrice - startPrice).toNumber()
    user.periodProfit += profit
  }

  // 4.5 AI 榜：持仓查询以 holdings 为起点，空仓 AI 账号不会出现在 userMap 中，需单独补齐
  if (options.aiOnly) {
    const aiUsers = await db.select({
      id: users.id,
      username: users.username,
      aiMode: users.aiMode,
      aiOperating: users.aiOperating,
      aiSystemPrompt: users.aiSystemPrompt,
      availableCash: users.availableCash,
    }).from(users).where(ne(users.aiMode, 'off'))

    for (const au of aiUsers) {
      if (userMap.has(au.id))
        continue
      userMap.set(au.id, {
        id: au.id,
        rank: 0,
        username: au.username,
        aiMode: au.aiMode,
        aiOperating: au.aiOperating,
        aiSystemPrompt: au.aiSystemPrompt,
        cash: Number(au.availableCash || 0),
        fundValue: 0,
        totalAssets: 0,
        periodProfit: 0,
        periodProfitRate: 0,
        holdingCount: 0,
      })
    }
  }

  // 5. 最终结算与排序
  const usersList = Array.from(userMap.values(), (u) => {
    // 挂载今日操作统计
    u.todayCounts = userCountsMap.get(u.id) || {
      total: 0,
      buy: 0,
      sell: 0,
      convert_in: 0,
      convert_out: 0,
      pending: 0,
      draft: 0,
    }

    // 实时总权益 = 数据库记录的现金 + 实时持仓市值
    const realTimeTotalAssets = u.cash + u.fundValue
    u.totalAssets = realTimeTotalAssets

    // 收益率计算
    // 分母(期初权益) = 期末权益 - 期间收益
    // 假设这是一个封闭系统(无充值提现)，则 期初 + 收益 = 期末
    // 如果 totalAssets 为 0 (空仓且无现金)，则收益率为 0
    const startEquity = realTimeTotalAssets - u.periodProfit

    if (startEquity > 0) {
      u.periodProfitRate = (u.periodProfit / startEquity) * 100
    }
    else {
      // 如果期初权益 <= 0 (理论上不应发生，除非亏光了或者数据异常)，收益率设为 0
      u.periodProfitRate = 0
    }

    // 总投资收益率 = (收益额 / 基金总投资成本)
    const totalCost = userCostMap.get(u.id) || 0
    if (totalCost > 0) {
      u.periodProfitRateOnCost = Number(((u.periodProfit / totalCost) * 100).toFixed(2))
    }
    else {
      u.periodProfitRateOnCost = 0
    }

    // 格式化小数位
    u.totalAssets = Number(u.totalAssets.toFixed(2))
    u.fundValue = Number(u.fundValue.toFixed(2))
    u.cash = Number(u.cash.toFixed(2))
    u.periodProfit = Number(u.periodProfit.toFixed(2))

    return u
  })

  // AI 榜仅保留 AI 账号
  const resultList = options.aiOnly
    ? usersList.filter(u => u.aiMode !== 'off')
    : usersList

  // 默认按收益额降序排序
  resultList.sort((a, b) => b.periodProfit - a.periodProfit)

  // 添加排名并截取前 50 名
  return resultList.slice(0, 50).map((u, index) => {
    u.rank = index + 1
    return u
  })
}
