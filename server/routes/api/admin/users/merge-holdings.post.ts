import { sql } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { z } from 'zod'
import { holdings } from '~~/server/database/schemas'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'

// 验证请求体
const mergeSchema = z.object({
  sourceUserId: z.number().int(),
  targetUserId: z.number().int(),
})

export default defineHandler(async (event) => {
  // 1. 权限验证
  const admin = getUserFromEvent(event)
  if (admin.role !== 'admin') {
    throw new HTTPError({ status: 403, statusText: 'Forbidden: Admins only' })
  }

  // 2. 参数解析
  const body = await event.req.json().catch(() => ({}))
  const { sourceUserId, targetUserId } = await mergeSchema.parseAsync(body)

  if (sourceUserId === targetUserId) {
    throw new HTTPError({ status: 400, statusText: '源用户和目标用户不能相同' })
  }

  const db = useDb()

  try {
    // 3. 核心逻辑：查出源用户的持仓，尝试插入目标用户
    const result = await db.execute(sql`
      INSERT INTO ${holdings} (user_id, fund_code, shares, cost_price)
      SELECT ${targetUserId}, fund_code, NULL, NULL
      FROM ${holdings}
      WHERE user_id = ${sourceUserId}
      ON CONFLICT (user_id, fund_code) DO NOTHING
    `)

    // result.rowCount 在 INSERT ... SELECT 语句中通常表示受影响的行数（即成功插入的行数）
    const insertedCount = result.rowCount

    return {
      message: '合并操作完成',
      addedCount: insertedCount,
    }
  }
  catch (error: any) {
    console.error('Merge holdings error:', error)
    throw new HTTPError({
      status: 500,
      statusText: `合并失败: ${error.message}`,
    })
  }
})
