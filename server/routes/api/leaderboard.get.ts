import type { LeaderboardPeriod } from '~/types/leaderboard'
import { HTTPError } from 'nitro/h3'
import { getLeaderboardData } from '~~/server/utils/leaderboard'

export default defineHandler(async (event) => {
  const query = getQuery(event)
  const period = (query.period as LeaderboardPeriod) || '1d'
  const aiOnly = query.aiOnly === 'true' || query.aiOnly === '1'

  try {
    const leaderboardData = await getLeaderboardData(period, { aiOnly })
    return leaderboardData
  }
  catch (error) {
    console.error(`获取排行榜数据(${period})时出错:`, error)
    throw new HTTPError({
      status: 500,
      statusText: '获取排行榜数据失败。',
    })
  }
})
