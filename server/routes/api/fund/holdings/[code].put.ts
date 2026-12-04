import { HTTPError } from 'nitro/h3'
import { z } from 'zod'
import { getUserFromEvent } from '~~/server/utils/auth'

// 更新 Zod schema
const holdingUpdateSchema = z.object({
  shares: z.number().positive('份额必须为正数').nullable().optional(),
  costPrice: z.number().positive('成本价必须为正数').nullable().optional(),
  attentionLevel: z.number().int().min(1).max(3).optional(),
  /** 全局操作策略 (自由文本, 写入 funds 表对所有用户生效, 供 AI 分析参考) */
  operationStrategy: z.string().max(2000).nullable().optional(),
}).refine(data => (data.shares && data.costPrice) || (!data.shares && !data.costPrice), {
  message: '持有份额和持仓成本价必须同时填写或同时不填。',
  path: ['shares'],
})

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event)
  const code = getRouterParam(event, 'code')
  if (!code)
    throw new HTTPError({ status: 400, statusText: '需要提供基金代码。' })

  try {
    const body = await event.req.json().catch(() => ({}))
    const data = await holdingUpdateSchema.parseAsync(body)
    const { operationStrategy, ...holdingData } = data
    const updated = await updateHolding(user.id, code, holdingData)
    // 操作策略是基金级全局设置, 单独写入 funds 表
    if (operationStrategy !== undefined)
      await setFundOperationStrategy(code, operationStrategy)
    return updated
  }
  catch (error) {
    if (error instanceof HoldingNotFoundError || error instanceof FundNotFoundError)
      throw new HTTPError({ status: 404, statusText: error.message })

    if (error instanceof z.ZodError)
      throw new HTTPError({ status: 400, statusText: error.message || '输入数据无效。' })

    console.error(`更新基金 ${code} 时出错:`, error)
    throw new HTTPError({ status: 500, statusText: '服务器内部错误' })
  }
})
