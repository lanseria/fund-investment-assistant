<script setup lang="ts">
const authStore = useAuthStore()
const { cycleTheme, currentTheme } = useTheme()
const colorMode = useColorMode()
const route = useRoute()

// 主导航分组：桌面端平铺，移动端抽屉内按组展示
const navGroups = [
  {
    title: '收益与分析',
    items: [
      { to: '/profit-analysis', label: '收益分析', icon: 'i-carbon-chart-line-data' },
      { to: '/fund-profits', label: '基金收益', icon: 'i-carbon-data-table' },
      { to: '/charts-overview', label: '策略视图', icon: 'i-carbon-analytics' },
    ],
  },
  {
    title: '交易与运营',
    items: [
      { to: '/daily-ops', label: '每日操作', icon: 'i-carbon-calendar' },
      { to: '/leaderboard', label: '排行榜', icon: 'i-carbon-trophy' },
      { to: '/sector-capital', label: '板块资金', icon: 'i-carbon-money' },
      { to: '/hs300-penetration', label: '300基金占比', icon: 'i-carbon-chart-line' },
    ],
  },
]
const navItems = navGroups.flatMap(group => group.items)

// 下拉菜单状态控制
const isUserMenuOpen = ref(false)
const isMobileMenuOpen = ref(false)
const userMenuRef = ref(null)

// 点击外部关闭用户菜单
onClickOutside(userMenuRef, () => {
  isUserMenuOpen.value = false
})

// 路由变化时收起菜单/抽屉
watch(() => route.fullPath, () => {
  isUserMenuOpen.value = false
  isMobileMenuOpen.value = false
})

function toggleDark() {
  colorMode.preference = colorMode.value === 'dark'
    ? 'light'
    : 'dark'
}

function handleLogout() {
  isUserMenuOpen.value = false
  isMobileMenuOpen.value = false
  authStore.logout()
}
</script>

<template>
  <main class="text-gray-800 font-sans bg-gray-50 min-h-screen dark:text-gray-200 dark:bg-gray-900">
    <!-- 导航栏 -->
    <header class="px-4 py-3 bg-white flex gap-3 shadow-sm items-center top-0 justify-between sticky z-sticky dark:bg-gray-800">
      <NuxtLink to="/" class="text-xl font-bold flex flex-shrink-0 gap-2 items-center" aria-label="返回持仓首页">
        <div i-carbon-finance class="text-primary" aria-hidden="true" />
        基金助手
      </NuxtLink>

      <!-- 桌面端主导航 -->
      <nav v-if="authStore.isAuthenticated" class="gap-0.5 hidden items-center xl:flex" aria-label="主导航">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="text-sm font-medium px-2.5 py-1.5 rounded-md flex gap-1.5 transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
          active-class="bg-primary/10 text-primary"
        >
          <div v-if="item.icon" :class="item.icon" class="text-base" aria-hidden="true" />
          {{ item.label }}
        </NuxtLink>
      </nav>

      <!-- 右侧操作区 -->
      <div v-if="authStore.isAuthenticated" class="flex flex-shrink-0 gap-1 items-center">
        <!-- 节假日导入提醒 (当年缺失或 12 月缺次年数据时显示) -->
        <HolidayReminderBadge class="hidden sm:block" />

        <!-- 桌面端用户菜单 -->
        <div ref="userMenuRef" class="hidden relative xl:block">
          <button
            type="button"
            class="px-3 py-2 rounded-md flex gap-2 transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
            :aria-expanded="isUserMenuOpen"
            aria-haspopup="menu"
            @click="isUserMenuOpen = !isUserMenuOpen"
          >
            <span class="font-medium">欢迎, {{ authStore.user?.username }}</span>
            <div class="i-carbon-chevron-down text-xs transition-transform duration-200" :class="{ 'rotate-180': isUserMenuOpen }" aria-hidden="true" />
          </button>

          <!-- 下拉菜单内容 -->
          <Transition name="fade">
            <div
              v-if="isUserMenuOpen"
              class="mt-2 border rounded-md bg-white min-w-56 shadow-lg right-0 top-full absolute z-overlay dark:border-gray-700 dark:bg-gray-800"
              role="menu"
            >
              <div class="py-1">
                <!-- 个人中心 -->
                <NuxtLink
                  to="/account"
                  class="text-sm px-4 py-2.5 text-left flex gap-3 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                  role="menuitem"
                  @click="isUserMenuOpen = false"
                >
                  <div i-carbon-user-avatar class="text-lg text-gray-500" aria-hidden="true" />
                  <span>个人中心</span>
                </NuxtLink>

                <!-- 切换主题 -->
                <button
                  type="button"
                  class="text-sm px-4 py-2.5 text-left flex gap-3 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                  role="menuitem"
                  @click="cycleTheme()"
                >
                  <div i-carbon-color-palette class="text-lg text-gray-500" aria-hidden="true" />
                  <div class="flex flex-col">
                    <span>切换主题</span>
                    <span class="text-xs text-gray-400">{{ currentTheme.label }}</span>
                  </div>
                </button>

                <!-- 切换深色模式 -->
                <button
                  type="button"
                  class="text-sm px-4 py-2.5 text-left flex gap-3 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                  role="menuitem"
                  @click="toggleDark()"
                >
                  <div class="i-carbon-sun dark:i-carbon-moon text-lg text-gray-500" aria-hidden="true" />
                  <span>{{ colorMode.value === 'dark' ? '切换亮色' : '切换深色' }}</span>
                </button>

                <div class="my-1 border-t dark:border-gray-700" role="separator" />

                <!-- 登出 -->
                <button
                  type="button"
                  class="text-sm text-red-600 px-4 py-2.5 text-left flex gap-3 w-full transition-colors items-center dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                  role="menuitem"
                  @click="handleLogout()"
                >
                  <div i-carbon-logout class="text-lg" aria-hidden="true" />
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>

        <!-- 移动端菜单按钮 -->
        <button
          type="button"
          class="p-2 icon-btn xl:hidden"
          :aria-expanded="isMobileMenuOpen"
          aria-controls="mobile-nav-drawer"
          aria-label="打开导航菜单"
          title="导航菜单"
          @click="isMobileMenuOpen = true"
        >
          <div i-carbon-menu class="text-xl" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div class="mx-auto max-w-320">
      <slot />
    </div>

    <!-- 移动端导航抽屉 -->
    <Teleport to="body">
      <Transition name="drawer">
        <div v-if="isMobileMenuOpen" class="inset-0 fixed z-modal xl:hidden">
          <div class="bg-black/50 inset-0 absolute" aria-hidden="true" @click="isMobileMenuOpen = false" />
          <aside
            id="mobile-nav-drawer"
            class="p-4 bg-white h-full max-w-[86vw] w-80 shadow-2xl right-0 top-0 absolute overflow-y-auto dark:bg-gray-800"
            role="dialog"
            aria-modal="true"
            aria-label="导航菜单"
          >
            <div class="pb-3 border-b flex items-center justify-between dark:border-gray-700">
              <span class="text-lg font-bold flex gap-2 items-center">
                <div i-carbon-finance class="text-primary" aria-hidden="true" />
                基金助手
              </span>
              <button
                type="button"
                class="p-2 icon-btn"
                aria-label="关闭导航菜单"
                title="关闭"
                @click="isMobileMenuOpen = false"
              >
                <div i-carbon-close class="text-xl" aria-hidden="true" />
              </button>
            </div>

            <nav class="py-2 space-y-4" aria-label="主导航">
              <div v-for="group in navGroups" :key="group.title">
                <p class="text-xs text-gray-400 font-semibold px-2 pb-1">
                  {{ group.title }}
                </p>
                <NuxtLink
                  v-for="item in group.items"
                  :key="item.to"
                  :to="item.to"
                  class="p-3 rounded-md flex gap-3 transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                  active-class="bg-primary/10 text-primary font-semibold"
                  @click="isMobileMenuOpen = false"
                >
                  <div :class="item.icon" class="text-lg" aria-hidden="true" />
                  {{ item.label }}
                </NuxtLink>
              </div>
            </nav>

            <div class="pt-3 border-t space-y-1 dark:border-gray-700">
              <HolidayReminderBadge class="block" />
              <NuxtLink
                to="/account"
                class="p-3 rounded-md flex gap-3 transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                @click="isMobileMenuOpen = false"
              >
                <div i-carbon-user-avatar class="text-lg" aria-hidden="true" />
                个人中心
              </NuxtLink>
              <button
                type="button"
                class="p-3 text-left rounded-md flex gap-3 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                @click="cycleTheme()"
              >
                <div i-carbon-color-palette class="text-lg" aria-hidden="true" />
                切换主题：{{ currentTheme.label }}
              </button>
              <button
                type="button"
                class="p-3 text-left rounded-md flex gap-3 w-full transition-colors items-center hover:bg-gray-100 dark:hover:bg-gray-700"
                @click="toggleDark()"
              >
                <div class="i-carbon-sun dark:i-carbon-moon text-lg" aria-hidden="true" />
                {{ colorMode.value === 'dark' ? '切换亮色' : '切换深色' }}
              </button>
              <button
                type="button"
                class="text-red-600 p-3 text-left rounded-md flex gap-3 w-full transition-colors items-center dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                @click="handleLogout()"
              >
                <div i-carbon-logout class="text-lg" aria-hidden="true" />
                退出登录
              </button>
            </div>
          </aside>
        </div>
      </Transition>
    </Teleport>
  </main>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}
.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}
.drawer-enter-active > aside,
.drawer-leave-active > aside {
  transition: transform 0.2s ease;
}
.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}
.drawer-enter-from > aside,
.drawer-leave-to > aside {
  transform: translateX(100%);
}
</style>
