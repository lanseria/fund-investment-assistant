import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { users } from '~~/server/database/schemas'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'

// 允许更新部分或全部字段
const updateAiConfigSchema = z.object({
  aiMode: z.enum(['auto', 'draft', 'off']).optional(),
  aiSystemPrompt: z.string().optional().nullable(),
  availableCash: z.number().optional(),
})

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event)
  const body = await event.req.json().catch(() => ({}))
  const data = await updateAiConfigSchema.parseAsync(body)

  const db = useDb()

  // 构建更新对象，过滤掉 undefined
  const updateData: Record<string, any> = {}
  if (data.aiMode !== undefined)
    updateData.aiMode = data.aiMode
  if (data.aiSystemPrompt !== undefined)
    updateData.aiSystemPrompt = data.aiSystemPrompt
  if (data.availableCash !== undefined)
    updateData.availableCash = String(data.availableCash)

  await db.update(users)
    .set(updateData)
    .where(eq(users.id, user.id))

  // 返回合并后的新配置以便前端更新 Store
  return { message: '配置已更新', config: updateData }
})
