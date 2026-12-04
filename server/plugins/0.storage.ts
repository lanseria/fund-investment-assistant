import { definePlugin } from 'nitro'
import redisDriver from 'unstorage/drivers/redis'

export default definePlugin(() => {
  const storage = useStorage()
  const config = useRuntimeConfig()

  // 从运行时配置动态传入凭据
  // base 即 Redis 实际键名的前缀 (如 fund-prod:localKey)，
  // 通过 NUXT_REDIS_KEY_PREFIX 区分不同部署实例，避免密钥/缓存串用
  const driver = redisDriver({
    base: config.redis.keyPrefix || 'fund',
    host: config.redis.host,
    port: 6379,
    password: config.redis.password,
    db: 0,
    // 显式传入 ioredis 导入：驱动内部用动态 import('ioredis') 解析客户端，
    // 字面量在打包器看来不可静态分析，Nitro (nf3) 追踪不到依赖，
    // 生产产物会缺失 ioredis 导致运行时 "Cannot import ioredis"。
    // 传入 lib 后走我们自己的字面量导入，打包器可正常追踪并打进产物。
    lib: () => import('ioredis'),
    // 其他 redis 连接器选项
  })

  // 挂载驱动
  storage.mount('redis', driver)
})
