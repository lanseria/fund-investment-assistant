import type { UserPayload } from './utils/auth'

declare module 'nuxt/schema' {
  interface RequestEventContext {
    userId?: number
    user?: UserPayload
  }
}
