import { HTTPError } from 'nitro/h3'
// File: server/routes/api/fund/holdings/[code]/sync-history.post.ts

export default defineHandler(async (event) => {
  const code = getRouterParam(event, 'code')
  if (!code)
    throw new HTTPError({ status: 400, statusText: 'Fund code is required.' })

  try {
    const count = await syncSingleFundHistory(code)
    return {
      message: `同步完成！新增 ${count} 条历史记录。`,
      count,
    }
  }
  catch (error) {
    if (error instanceof HoldingNotFoundError)
      throw new HTTPError({ status: 404, statusText: error.message })

    console.error(`手动同步基金 ${code} 历史数据时出错:`, error)
    throw new HTTPError({ status: 500, statusText: '同步失败，请查看服务器日志。' })
  }
})
