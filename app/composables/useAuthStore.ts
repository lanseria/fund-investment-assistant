import type { UserPayload } from '~~/server/utils/auth'
import { acceptHMRUpdate, defineStore } from 'pinia'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserPayload | null>(null)
  const isLoadingUser = ref(false)
  /** 非 401 的认证检查失败(网络/5xx): 不应把用户当成未登录 */
  const authError = ref<unknown>(null)
  let fetchUserPromise: Promise<void> | null = null

  const isAuthenticated = computed(() => !!user.value)
  const isAdmin = computed(() => user.value?.role === 'admin')

  async function login(credentials: { username: string, password: any }) {
    const data = await $fetch<{ user: UserPayload }>('/api/auth/login', {
      method: 'POST',
      body: credentials,
    })
    authError.value = null
    user.value = data.user
    await navigateTo('/')
  }

  async function fetchUser() {
    if (user.value)
      return
    if (fetchUserPromise)
      return fetchUserPromise

    isLoadingUser.value = true
    authError.value = null
    const p = (async () => {
      try {
        const headers = import.meta.server
          ? useRequestHeaders(['cookie'])
          : undefined
        user.value = await apiFetch<UserPayload>('/api/auth/me', { headers })
      }
      catch (e: any) {
        const status = e?.status ?? e?.statusCode ?? e?.response?.status
        if (status === 401) {
          user.value = null
        }
        else {
          // 网络抖动/5xx 不等于未登录: 记录错误, 由路由中间件给出重试提示
          console.error('Non-401 error during fetchUser:', e)
          authError.value = e
        }
      }
      finally {
        isLoadingUser.value = false
        fetchUserPromise = null
      }
    })()
    fetchUserPromise = p
    return p
  }

  async function logout() {
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    }
    catch (e) {
      console.error('Error during logout:', e)
    }
    finally {
      // 清空所有用户维度状态, 避免下一位登录者看到上一位的会话/持仓/定投计划
      useChatStore().reset()
      useHoldingStore().reset()
      useDcaPlanStore().reset()
      authError.value = null
      // 必须手动清除客户端状态，否则跳转到 login 页面时会被判断为已登录从而弹回首页
      user.value = null
      if (import.meta.client) {
        try {
          clearNuxtData()
        }
        catch (e) {
          console.error('Error clearing Nuxt data on logout:', e)
        }
        await navigateTo('/login', { replace: true })
      }
    }
  }

  return {
    user,
    isLoadingUser,
    authError,
    isAuthenticated,
    isAdmin,
    login,
    fetchUser,
    logout,
  }
})

if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useAuthStore, import.meta.hot))
