import { env } from 'node:process'
import Redis from 'ioredis'

/**
 * 任务互斥锁：
 * - 进程内用 Set 防止同一进程内重复触发；
 * - 生产环境再叠加 Redis `SET key token PX ttl NX` 分布式锁，多实例/手动触发同时到达时只有一个执行；
 * - 释放时用 Lua 比对 token，避免误删其他实例持有的锁；Redis 不可用时退化为单进程锁并记录告警。
 * - Vitest 下只用单进程锁（不连接 Redis），便于单测。
 */
const localLocks = new Set<string>()

function lockKey(name: string) {
  return `fund:task-lock:${name}`
}

interface RedisLockHandle {
  redis: Redis
  token: string
}

async function acquireRedisLock(name: string, ttlSeconds: number): Promise<RedisLockHandle | 'busy' | null> {
  const config = useRuntimeConfig() as any
  const host = config.redis?.host
  if (!host)
    return null

  let redis: Redis | null = null
  try {
    redis = new Redis({
      host,
      port: 6379,
      password: config.redis?.password || undefined,
      connectTimeout: 2000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      lazyConnect: true,
    })
    await redis.connect()
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const ok = await redis.set(lockKey(name), token, 'PX', ttlSeconds * 1000, 'NX')
    if (ok !== 'OK') {
      redis.disconnect()
      return 'busy'
    }
    return { redis, token }
  }
  catch (error) {
    console.warn(`[TaskLock] Redis 不可用，退化为单进程锁 (${name}):`, error instanceof Error
      ? error.message
      : error)
    redis?.disconnect()
    return null
  }
}

async function releaseRedisLock(handle: RedisLockHandle, name: string) {
  try {
    await handle.redis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end',
      1,
      lockKey(name),
      handle.token,
    )
  }
  catch (error) {
    console.warn(`[TaskLock] 释放 Redis 锁失败 (${name}):`, error instanceof Error
      ? error.message
      : error)
  }
  finally {
    handle.redis.disconnect()
  }
}

/**
 * 在互斥锁保护下执行任务。
 * @param name 任务名（锁 key 后缀）
 * @param ttlSeconds 锁租期，防止进程崩溃后永远占锁
 * @param fn 任务主体
 * @param onBusy 已有实例在执行时的返回值
 */
export async function withTaskLock<T>(
  name: string,
  ttlSeconds: number,
  fn: () => Promise<T>,
  onBusy: () => T,
): Promise<T> {
  if (localLocks.has(name))
    return onBusy()
  localLocks.add(name)

  let redisLock: RedisLockHandle | 'busy' | null = null
  try {
    const useRedis = !env.VITEST && env.TASK_LOCK_DISABLED !== 'true'
    if (useRedis) {
      redisLock = await acquireRedisLock(name, ttlSeconds)
      if (redisLock === 'busy') {
        console.warn(`[TaskLock] ${name} 已有其他实例在执行，本次跳过`)
        return onBusy()
      }
    }
    return await fn()
  }
  finally {
    if (redisLock && redisLock !== 'busy')
      await releaseRedisLock(redisLock, name)
    localLocks.delete(name)
  }
}
