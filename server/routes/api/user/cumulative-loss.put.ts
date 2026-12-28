import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { users } from '~~/server/database/schemas'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'
import { emitter } from '~~/server/utils/emitter'
import { getUserHoldingsAndSummary } from '~~/server/utils/holdingAnalysis'
import { buildCumulativeLossView, deriveHistoricalLoss } from '~~/shared/cumulativeLoss'

// 只接收"累计亏损"总额(含历史); 正数=亏损, 负数=盈利。
// 历史亏损由后端按当前持仓的累计持有收益反推, 不接受前端直接改历史锚点。
const updateCumulativeLossSchema = z.object({
  cumulativeLoss: z.number().min(-1e14).max(1e14),
})

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event)
  const body = await event.req.json().catch(() => ({}))
  const data = await updateCumulativeLossSchema.parseAsync(body)

  // 与持仓列表"持有收益"合计同口径(按最新确认净值, 非今日预估盈亏):
  // summary.totalHoldingProfit = Σ(份额 × 最新确认净值 - 份额 × 成本价)
  const { summary } = await getUserHoldingsAndSummary(user.id)
  const holdingProfit = summary.totalHoldingProfit
  const historicalLoss = deriveHistoricalLoss(data.cumulativeLoss, holdingProfit)

  const db = useDb()
  await db.update(users)
    .set({
      historicalLoss: String(historicalLoss),
    })
    .where(eq(users.id, user.id))

  // 通知 SSE 连接刷新持仓摘要, 让其他页面/标签页同步新的累计亏损
  emitter.emit('holdings:updated')

  return {
    message: '累计亏损已更新',
    ...buildCumulativeLossView(
      historicalLoss,
      holdingProfit,
    ),
  }
})
