// app/middleware/auth.global.ts
const publicPages = ['/login']

export default defineNuxtRouteMiddleware(async (to) => {
  if (publicPages.includes(to.path))
    return

  const authStore = useAuthStore()

  // 1. 如果状态中没有用户信息，尝试从服务端拉取（利用 Cookie 恢复会话）
  if (!authStore.isAuthenticated) {
    await authStore.fetchUser()
  }

  // 2. 拉取后再次检查：只有确认未登录才跳登录页；网络/服务异常不误判为未登录
  if (!authStore.isAuthenticated) {
    if (authStore.authError) {
      return abortNavigation(createError({
        statusCode: 503,
        statusText: '服务暂时不可用',
        message: '无法验证登录状态，请检查网络或服务状态后刷新页面重试。',
        fatal: true,
      }))
    }
    return navigateTo('/login', { replace: true })
  }
})
