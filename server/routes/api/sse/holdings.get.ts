/* eslint-disable no-console */
import type { H3Event } from 'nitro/h3'
import { createEventStream } from 'nitro/h3'
import { getUserFromEvent } from '~~/server/utils/auth'
import { emitter } from '~~/server/utils/emitter'

export default defineHandler(async (event) => {
  const user = getUserFromEvent(event)
  const eventStream = createEventStream(event as H3Event)

  async function sendUpdate() {
    try {
      const data = await getUserHoldingsAndSummary(user.id)
      await eventStream.push(JSON.stringify(data))
    }
    catch (e) {
      console.error(`[SSE] Error sending update to user ${user.id}:`, e)
    }
  }

  emitter.on('holdings:updated', sendUpdate)

  eventStream.onClosed(async () => {
    console.log(`[SSE] Connection closed for user ${user.id}. Removing listener.`)
    emitter.off('holdings:updated', sendUpdate)
    await eventStream.close()
  })

  sendUpdate()
  return eventStream.send()
})
