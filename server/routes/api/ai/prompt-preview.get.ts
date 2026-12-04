// server/routes/api/ai/prompt-preview.get.ts
import { eq } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { users } from '~~/server/database/schemas'
import { generateAiPrompt } from '~~/server/utils/aiTrader/prompt'
import { getUserFromEvent } from '~~/server/utils/auth'
import { useDb } from '~~/server/utils/db'
import { getUserHoldingsAndSummary } from '~~/server/utils/holdingAnalysis'

export default defineHandler(async (event) => {
  const currentUser = getUserFromEvent(event)
  const query = getQuery(event)
  const targetUserId = Number(query.userId)

  if (!targetUserId) {
    throw new HTTPError({ status: 400, statusText: 'Missing userId' })
  }

  // 权限校验：Admin 可以查看任何人，普通用户只能查看自己
  if (currentUser.role !== 'admin' && currentUser.id !== targetUserId) {
    throw new HTTPError({ status: 403, statusText: 'Forbidden' })
  }

  const db = useDb()
  const targetUser = await db.query.users.findFirst({
    where: eq(users.id, targetUserId),
  })

  if (!targetUser) {
    throw new HTTPError({ status: 404, statusText: 'User not found' })
  }

  // 1. 获取持仓数据
  const { holdings } = await getUserHoldingsAndSummary(targetUser.id)

  const currentCash = Number(targetUser.availableCash || 0)

  // 3. 生成 Prompt
  try {
    const { fullPromptLog } = await generateAiPrompt(holdings, {
      availableCash: currentCash,
      aiSystemPrompt: targetUser.aiSystemPrompt,
    })

    return { prompt: fullPromptLog }
  }
  catch (e: any) {
    throw new HTTPError({ status: 500, statusText: e.message })
  }
})
