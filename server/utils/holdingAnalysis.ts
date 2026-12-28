// server/utils/holdingAnalysis.ts
import BigNumber from 'bignumber.js'
import { isSameDay } from 'date-fns'
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { fundFees, funds, fundTransactions, holdings, navHistory, sectorBindings, sectorCapitalHistory, strategySignals, users } from '~~/server/database/schemas'
import { useDb } from '~~/server/utils/db'
import { buildCumulativeLossView } from '~~/shared/cumulativeLoss'

/**
 * 批量获取指定基金代码最近19天的净值总和与数量
 * 用于计算实时 MA20
 */
async function getBatchLast19NavSums(codes: string[]) {
  if (codes.length === 0)
    return new Map<string, { sum: number, count: number }>()

  const db = useDb()
  const query = sql`
    WITH RankedNavs AS (
      SELECT 
        code, 
        nav,
        ROW_NUMBER() OVER (PARTITION BY code ORDER BY nav_date DESC) as rn
      FROM ${navHistory}
      WHERE code IN ${codes}
    )
    SELECT 
      code, 
      SUM(nav) as total_nav, 
      COUNT(nav) as nav_count
    FROM RankedNavs
    WHERE rn <= 19
    GROUP BY code
  `

  const result = await db.execute(query)
  const map = new Map<string, { sum: number, count: number }>()

  for (const row of result.rows) {
    map.set(String(row.code), {
      sum: Number(row.total_nav),
      count: Number(row.nav_count),
    })
  }

  return map
}

/**
 * 批量获取指定基金代码最近 2 条已确认净值 (最新 + 前一交易日)
 * 用于计算昨日收益: 昨日收益 = 份额 × (最新净值 - 前一净值),基准市值 = 份额 × 前一净值
 */
export async function getBatchLatest2Navs(codes: string[]) {
  if (codes.length === 0)
    return new Map<string, { latest: number, prev: number | null }>()

  const db = useDb()
  const query = sql`
    WITH RankedNavs AS (
      SELECT
        code,
        nav,
        ROW_NUMBER() OVER (PARTITION BY code ORDER BY nav_date DESC) as rn
      FROM ${navHistory}
      WHERE code IN ${codes}
    )
    SELECT code, nav, rn
    FROM RankedNavs
    WHERE rn <= 2
    ORDER BY code, rn
  `

  const result = await db.execute(query)
  const map = new Map<string, { latest: number, prev: number | null }>()
  for (const row of result.rows) {
    const code = String(row.code)
    const nav = Number(row.nav)
    if (Number(row.rn) === 1) {
      map.set(code, { latest: nav, prev: null })
    }
    else {
      const entry = map.get(code)
      if (entry)
        entry.prev = nav
    }
  }
  return map
}

/**
 * 为按日期升序的净值序列原地附加 maN 字段（滚动窗口求和，复杂度 O(n)）。
 * 旧实现逐点 slice + reduce 是 O(n×ma)：3860 条历史 × 四条均线时约 60 万次
 * BigNumber 运算，占满「基础走势」接口耗时；滚动窗口保持同样的 BigNumber 精度，
 * 运算量降到约 3 万次。
 */
export function attachMovingAverages<T extends { nav: BigNumber }>(data: T[], maOptions: number[]): T[] {
  for (const ma of maOptions) {
    if (ma <= 0 || data.length < ma)
      continue

    let sum = new BigNumber(0)
    for (let i = 0; i < data.length; i++) {
      sum = sum.plus(data[i]!.nav)
      if (i >= ma)
        sum = sum.minus(data[i - ma]!.nav)
      if (i >= ma - 1)
        (data[i] as any)[`ma${ma}`] = Number(sum.dividedBy(ma).toFixed(4))
    }
  }
  return data
}

/**
 * 获取历史和MA
 */
export async function getHistoryWithMA(code: string, startDate?: string, endDate?: string, maOptions: number[] = []) {
  const db = useDb()
  const query = db.select().from(navHistory).where(
    and(
      eq(navHistory.code, code),
      startDate
        ? gte(navHistory.navDate, startDate)
        : undefined,
      endDate
        ? lte(navHistory.navDate, endDate)
        : undefined,
    ),
  ).orderBy(desc(navHistory.navDate))

  const records = await query
  if (!records.length)
    return []

  const data = records.map(r => ({
    date: r.navDate,
    nav: new BigNumber(r.nav),
  })).reverse()

  attachMovingAverages(data, maOptions)

  return data.map(point => ({
    ...point,
    nav: point.nav.toNumber(),
  }))
}

/**
 * 判断基金的估值更新时间是否为今日
 */
export function isEstimateFresh(updateTime: Date | null): boolean {
  if (!updateTime)
    return false
  return isSameDay(updateTime, new Date())
}

/**
 * 获取指定用户的所有持仓数据及其汇总信息
 */
export async function getUserHoldingsAndSummary(userId: number) {
  const db = useDb()

  // 获取用户信息（现金、历史累计亏损锚点）
  const userInfo = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { availableCash: true, historicalLoss: true },
  })
  const userCash = new BigNumber(userInfo?.availableCash || 0)
  const userHistoricalLoss = new BigNumber(userInfo?.historicalLoss || 0)

  const userHoldings = await db.query.holdings.findMany({
    where: eq(holdings.userId, userId),
    with: {
      fund: true,
    },
  })

  // 获取用户所有状态为 'pending' 和 'draft' 的交易记录
  const pendingTxs = await db.query.fundTransactions.findMany({
    where: and(
      eq(fundTransactions.userId, userId),
      inArray(fundTransactions.status, ['pending', 'draft']),
    ),
    orderBy: [
      desc(fundTransactions.createdAt),
    ],
  })

  // 获取用户所有状态为 'confirmed' 的历史交易记录
  const confirmedTxs = await db.query.fundTransactions.findMany({
    where: and(
      eq(fundTransactions.userId, userId),
      eq(fundTransactions.status, 'confirmed'),
    ),
    orderBy: [
      desc(fundTransactions.orderDate),
      desc(fundTransactions.createdAt),
    ],
  })

  // 将待处理交易记录按 fundCode 分组
  const pendingTxMap = new Map<string, any[]>()
  for (const tx of pendingTxs) {
    if (!pendingTxMap.has(tx.fundCode)) {
      pendingTxMap.set(tx.fundCode, [])
    }
    pendingTxMap.get(tx.fundCode)!.push({
      id: tx.id,
      type: tx.type,
      status: tx.status,
      orderAmount: tx.orderAmount
        ? Number(tx.orderAmount)
        : null,
      orderShares: tx.orderShares
        ? Number(tx.orderShares)
        : null,
      orderDate: tx.orderDate,
      createdAt: tx.createdAt,
    })
  }

  // 将交易记录按 fundCode 分组
  const historyTxMap = new Map<string, any[]>()
  for (const tx of confirmedTxs) {
    if (!historyTxMap.has(tx.fundCode)) {
      historyTxMap.set(tx.fundCode, [])
    }
    const list = historyTxMap.get(tx.fundCode)!
    if (list.length < 7) {
      list.push({
        id: tx.id,
        type: tx.type,
        date: tx.orderDate,
        amount: tx.confirmedAmount
          ? Number(tx.confirmedAmount)
          : null,
        shares: tx.confirmedShares
          ? Number(tx.confirmedShares)
          : null,
        nav: tx.confirmedNav
          ? Number(tx.confirmedNav)
          : null,
      })
    }
  }

  if (userHoldings.length === 0) {
    // 无持仓时当前持仓亏损为 0, 累计亏损即历史亏损锚点本身
    const emptyLossView = buildCumulativeLossView(userHistoricalLoss.toNumber(), 0)
    return {
      holdings: [],
      summary: {
        totalHoldingAmount: 0,
        totalEstimateAmount: 0,
        totalProfitLoss: 0,
        totalPercentageChange: 0,
        count: 0,
        cash: userCash.toNumber(),
        totalAssets: userCash.toNumber(),
        staleCount: 0,
        yesterdayProfit: 0,
        yesterdayProfitRate: 0,
        totalHoldingProfit: 0,
        historicalLoss: emptyLossView.historicalLoss,
        currentLoss: 0,
        cumulativeLoss: emptyLossView.cumulativeLoss,
      },
    }
  }

  const holdingCodes = userHoldings.map(h => h.fundCode)
  const latestSignalsRaw = await db
    .selectDistinctOn([strategySignals.fundCode, strategySignals.strategyName], {
      fundCode: strategySignals.fundCode,
      strategyName: strategySignals.strategyName,
      signal: strategySignals.signal,
      latestDate: strategySignals.latestDate,
    })
    .from(strategySignals)
    .where(inArray(strategySignals.fundCode, holdingCodes))
    .orderBy(
      desc(strategySignals.fundCode),
      desc(strategySignals.strategyName),
      desc(strategySignals.latestDate),
    )

  const signalsMap = new Map<string, Record<string, string>>()
  for (const s of latestSignalsRaw) {
    if (!signalsMap.has(s.fundCode))
      signalsMap.set(s.fundCode, {})
    signalsMap.get(s.fundCode)![s.strategyName] = s.signal
  }
  const historyStatsMap = await getBatchLast19NavSums(holdingCodes)

  // 昨日收益: 需要最新 + 前一交易日的已确认净值
  const latest2NavsMap = await getBatchLatest2Navs(holdingCodes)

  // 批量获取持仓基金的费率信息(仅前端展示用)
  const feesRecords = await db.query.fundFees.findMany({
    where: inArray(fundFees.fundCode, holdingCodes),
  })
  const feesMap = new Map(feesRecords.map(f => [f.fundCode, f]))

  // 批量获取每只基金所属板块的最新主力行为
  // 关联链：funds.sector → sector_bindings.dict_value → sector_bindings.sector_code → sector_capital_daily.sector_code
  // 取每个基金最新一条快照的 mainAction，构建 Map<fundCode, mainAction>
  const sectorActionMap = new Map<string, string>()
  if (holdingCodes.length > 0) {
    const sectorActionRaw = await db.execute(sql`
      WITH latest AS (
        SELECT
          scd.sector_code,
          scd.dict_value,
          scd.main_action,
          ROW_NUMBER() OVER (PARTITION BY scd.sector_code ORDER BY scd.date DESC) AS rn
        FROM ${sectorCapitalHistory} scd
        WHERE scd.dict_value IS NOT NULL
      )
      SELECT f.code AS fund_code, l.main_action AS main_action
      FROM ${funds} f
      JOIN ${sectorBindings} sb ON sb.dict_value = f.sector
      JOIN latest l ON l.sector_code = sb.sector_code AND l.rn = 1
      WHERE f.code IN ${holdingCodes}
    `)
    for (const row of sectorActionRaw.rows) {
      const action = row.main_action as string | null
      if (action)
        sectorActionMap.set(row.fund_code as string, action)
    }
  }

  let totalHoldingAmount = new BigNumber(0)
  let totalEstimateAmount = new BigNumber(0)
  let heldCount = 0
  // 当前持仓累计持有收益合计 (持有收益 = 持有市值 - 持有成本, 按最新确认净值; 即持仓列表"持有收益"合计)
  // 注意: 与 totalProfitLoss(今日预估盈亏)不同, 这是持仓自买入以来的累计盈亏
  let totalHoldingProfit = new BigNumber(0)

  // 今日有效收益相关（排除过期估值）
  let freshHoldingAmount = new BigNumber(0)
  let freshEstimateAmount = new BigNumber(0)
  let staleCount = 0

  // 昨日收益相关（基于已确认净值,昨日收益 = 份额 × (最新净值 - 前一净值)）
  let yesterdayProfitTotal = new BigNumber(0)
  let yesterdayBaseAmount = new BigNumber(0)

  const formattedHoldings = userHoldings.map((h) => {
    const { fund: fundInfo } = h
    if (!fundInfo)
      return null

    const isHeld = h.shares !== null && h.costPrice !== null && new BigNumber(h.shares).isGreaterThan(0)

    let bias20: number | null = null
    const historyStats = historyStatsMap.get(fundInfo.code)

    const estimateIsFresh = isEstimateFresh(fundInfo.todayEstimateUpdateTime)

    const currentPrice = fundInfo.todayEstimateNav && estimateIsFresh
      ? Number(fundInfo.todayEstimateNav)
      : Number(fundInfo.yesterdayNav)

    if (currentPrice > 0 && historyStats) {
      const totalSum = new BigNumber(historyStats.sum).plus(currentPrice)
      const count = historyStats.count + 1

      if (count > 0) {
        const ma20 = totalSum.dividedBy(count)
        bias20 = new BigNumber(currentPrice)
          .minus(ma20)
          .dividedBy(ma20)
          .times(100)
          .toNumber()
      }
    }

    let holdingData: any = {
      code: fundInfo.code,
      name: fundInfo.name,
      sector: fundInfo.sector,
      attentionLevel: h.attentionLevel,
      operationStrategy: fundInfo.operationStrategy,
      yesterdayNav: Number(fundInfo.yesterdayNav),
      todayEstimateNav: fundInfo.todayEstimateNav,
      percentageChange: fundInfo.percentageChange,
      todayEstimateUpdateTime: fundInfo.todayEstimateUpdateTime?.toISOString() || null,
      // 昨日收益(基于已确认净值): 收益 = 份额 × (最新净值 - 前一净值), 收益率 = 净值涨幅; 新基金无前一净值为 null
      yesterdayChangeRate: null as number | null,
      yesterdayProfit: null as number | null,
      /** 前一交易日净值 (昨日收益的计算基准,最新净值的前一条) */
      prevNav: null as number | null,
      // base 标签位优先展示板块主力行为；未绑定/无数据时回退到基础走势信号
      signals: sectorActionMap.has(fundInfo.code)
        ? {
            ...(signalsMap.get(fundInfo.code) || {}),
            base: sectorActionMap.get(fundInfo.code)!,
          }
        : (signalsMap.get(fundInfo.code) || {}),
      bias20,
      pendingTransactions: pendingTxMap.get(fundInfo.code) || [],
      recentTransactions: historyTxMap.get(fundInfo.code) || [],
      fees: feesMap.get(fundInfo.code) || null,
    }

    if (isHeld) {
      heldCount++
      const shares = new BigNumber(h.shares!)
      const costPrice = new BigNumber(h.costPrice!)
      const yesterdayNav = new BigNumber(fundInfo.yesterdayNav)

      const totalCost = shares.times(costPrice)
      const holdingAmount = shares.times(yesterdayNav)
      const holdingProfitAmount = holdingAmount.minus(totalCost)
      const holdingProfitRate = totalCost.isGreaterThan(0)
        ? holdingProfitAmount.dividedBy(totalCost).times(100)
        : new BigNumber(0)

      const estimateAmount = fundInfo.todayEstimateNav && estimateIsFresh
        ? shares.times(new BigNumber(fundInfo.todayEstimateNav))
        : holdingAmount

      // 昨日收益(已确认口径): 用 navHistory 最新两条净值计算,与"估算涨跌"的昨日净值基准相互独立
      const latest2 = latest2NavsMap.get(fundInfo.code)
      if (latest2 && latest2.prev !== null && latest2.prev > 0) {
        const yesterdayChangeRate = new BigNumber(latest2.latest).minus(latest2.prev).dividedBy(latest2.prev).times(100)
        const yesterdayProfit = shares.times(latest2.latest).minus(shares.times(latest2.prev))
        holdingData.yesterdayChangeRate = yesterdayChangeRate.toNumber()
        holdingData.yesterdayProfit = yesterdayProfit.toNumber()
        holdingData.prevNav = latest2.prev
        yesterdayProfitTotal = yesterdayProfitTotal.plus(yesterdayProfit)
        yesterdayBaseAmount = yesterdayBaseAmount.plus(shares.times(latest2.prev))
      }

      totalHoldingAmount = totalHoldingAmount.plus(holdingAmount)
      totalEstimateAmount = totalEstimateAmount.plus(estimateAmount)
      totalHoldingProfit = totalHoldingProfit.plus(holdingProfitAmount)

      // 今日有效收益统计
      if (estimateIsFresh) {
        freshHoldingAmount = freshHoldingAmount.plus(holdingAmount)
        freshEstimateAmount = freshEstimateAmount.plus(estimateAmount)
      }
      else {
        staleCount++
      }

      holdingData = {
        ...holdingData,
        shares: shares.toNumber(),
        costPrice: costPrice.toNumber(),
        holdingAmount: holdingAmount.toNumber(),
        holdingProfitAmount: holdingProfitAmount.toNumber(),
        holdingProfitRate: holdingProfitRate.toNumber(),
        todayEstimateAmount: estimateAmount.toNumber(),
      }
    }
    else {
      holdingData = {
        ...holdingData,
        shares: null,
        costPrice: null,
        holdingAmount: null,
        holdingProfitAmount: null,
        holdingProfitRate: null,
        todayEstimateAmount: null,
      }
    }
    return holdingData
  }).filter(Boolean)

  formattedHoldings.sort((a, b) => {
    const aIsHeld = a.holdingAmount !== null
    const bIsHeld = b.holdingAmount !== null

    // 第一优先级：已持仓的排前面
    if (aIsHeld && !bIsHeld)
      return -1
    if (!aIsHeld && bIsHeld)
      return 1

    // 都已持仓：按持有市值降序
    if (aIsHeld && bIsHeld)
      return b.holdingAmount! - a.holdingAmount!

    // 以下都是未持仓（关注）的基金
    // 第二优先级：有待处理交易（即将买入）的排前面，纯关注的排后面
    const aPendingCount = a.pendingTransactions?.length ?? 0
    const bPendingCount = b.pendingTransactions?.length ?? 0

    if (aPendingCount > 0 && bPendingCount === 0)
      return -1
    if (aPendingCount === 0 && bPendingCount > 0)
      return 1

    // 都有待处理交易：按最新待处理交易时间降序（最近操作的排前面）
    if (aPendingCount > 0 && bPendingCount > 0) {
      const aTime = a.pendingTransactions?.[0]?.createdAt
      const bTime = b.pendingTransactions?.[0]?.createdAt
      if (aTime && bTime)
        return new Date(bTime).getTime() - new Date(aTime).getTime()
    }

    // 都是纯关注基金：按基金代码升序
    return a.code.localeCompare(b.code)
  })

  const totalProfitLoss = freshEstimateAmount.minus(freshHoldingAmount)
  const totalPercentageChange = freshHoldingAmount.isGreaterThan(0)
    ? totalProfitLoss.dividedBy(freshHoldingAmount).times(100)
    : new BigNumber(0)

  const totalAssetsValue = totalEstimateAmount.plus(userCash)

  // 昨日收益率 = 昨日收益合计 / 前一净值基准市值 (无持仓或基准为 0 时为 0)
  const yesterdayProfitRate = yesterdayBaseAmount.isGreaterThan(0)
    ? yesterdayProfitTotal.dividedBy(yesterdayBaseAmount).times(100)
    : new BigNumber(0)

  // 累计亏损动态合成: 历史亏损锚点 + 当前持仓亏损(= -当前持仓累计持有收益)
  // 口径为持仓"持有收益"合计(按最新确认净值), 不是今日预估盈亏 totalProfitLoss
  const lossView = buildCumulativeLossView(userHistoricalLoss.toNumber(), totalHoldingProfit.toNumber())

  return {
    holdings: formattedHoldings,
    summary: {
      totalHoldingAmount: totalHoldingAmount.toNumber(),
      totalEstimateAmount: totalEstimateAmount.toNumber(),
      totalProfitLoss: totalProfitLoss.toNumber(),
      totalPercentageChange: totalPercentageChange.toNumber(),
      count: heldCount,
      cash: userCash.toNumber(),
      totalAssets: totalAssetsValue.toNumber(),
      staleCount,
      yesterdayProfit: yesterdayProfitTotal.toNumber(),
      yesterdayProfitRate: yesterdayProfitRate.toNumber(),
      totalHoldingProfit: totalHoldingProfit.toNumber(),
      historicalLoss: lossView.historicalLoss,
      currentLoss: lossView.currentLoss,
      cumulativeLoss: lossView.cumulativeLoss,
    },
  }
}
