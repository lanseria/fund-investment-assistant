// server/routes/api/market/index.get.ts
import { getCachedMarketData } from '~~/server/utils/market'

export default defineHandler(async () => {
  return await getCachedMarketData()
})
