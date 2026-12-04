import { env } from 'node:process'
import { HTTPError } from 'nitro/h3'

export default defineHandler(async () => {
  // [安全措施] 仅在开发环境中允许此操作
  if (env.NODE_ENV !== 'development') {
    throw new HTTPError({
      status: 403,
      statusText: 'Forbidden: This endpoint is only available in development mode.',
    })
  }

  const result = await runTask('fund:processTransactions')
  return { result }
})
