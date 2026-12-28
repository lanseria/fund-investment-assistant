<script setup lang="ts">
const authStore = useAuthStore()
const { cycleTheme, currentTheme } = useTheme()

const menuItems = computed(() => [
  {
    to: '/account',
    icon: 'i-carbon-dashboard',
    label: '账户总览',
    admin: false,
  },
  {
    to: '/account/personal-info',
    icon: 'i-carbon-user-avatar',
    label: '个人信息',
    admin: false,
  },
])

const adminMenuItems = computed(() => [
  { to: '/account/users', icon: 'i-carbon-group-account', label: '用户管理' },
  { to: '/account/funds', icon: 'i-carbon-currency', label: '基金管理' },
  { to: '/account/dictionaries', icon: 'i-carbon-book', label: '字典管理' },
  { to: '/account/holidays', icon: 'i-carbon-calendar', label: '节假日管理' },
])
</script>

<template>
  <main class="text-gray-800 font-sans bg-gray-50 min-h-screen dark:text-gray-200 dark:bg-gray-900">
    <!-- 顶栏 -->
    <header class="px-4 py-3 bg-white flex gap-3 shadow-sm items-center top-0 justify-between sticky z-sticky dark:bg-gray-800">
      <NuxtLink to="/" class="flex gap-2 items-center" aria-label="返回持仓主页">
        <div i-carbon-arrow-left aria-hidden="true" />
        <span class="text-lg font-bold">返回主页</span>
      </NuxtLink>
      <div class="flex gap-2 items-center">
        <span class="text-sm hidden sm:inline">{{ authStore.user?.username }}</span>
        <button type="button" class="p-2 icon-btn" :title="`切换主题: ${currentTheme.label}`" :aria-label="`切换主题: ${currentTheme.label}`" @click="cycleTheme()">
          <div i-carbon-color-palette aria-hidden="true" />
        </button>
        <DarkToggle />
        <button type="button" class="p-2 icon-btn" title="登出" aria-label="退出登录" @click="authStore.logout()">
          <div i-carbon-logout aria-hidden="true" />
        </button>
      </div>
    </header>

    <!-- 主体内容 -->
    <div class="p-4 flex flex-col gap-4 lg:p-8 sm:p-6 md:flex-row md:gap-8">
      <!-- 侧边栏：桌面纵向，移动端横向滚动标签 -->
      <aside class="md:flex-shrink-0 md:w-56">
        <nav
          class="pb-1 flex gap-1 overflow-x-auto md:pb-0 md:flex-col md:gap-0 md:overflow-visible md:space-y-1"
          aria-label="账户导航"
        >
          <!-- 个人区 -->
          <p class="text-xs text-gray-400 font-semibold px-3 pb-1 pt-2 hidden md:block">
            个人
          </p>
          <NuxtLink
            v-for="item in menuItems"
            :key="item.to"
            :to="item.to"
            class="p-2.5 rounded-md flex flex-shrink-0 gap-3 whitespace-nowrap transition-colors items-center md:p-3 hover:bg-gray-200 dark:hover:bg-gray-700"
            :active-class="item.to === '/account' ? '' : 'bg-primary/10 text-primary font-semibold'"
            exact-active-class="bg-primary/10 text-primary font-semibold"
          >
            <div :class="item.icon" class="text-xl" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </NuxtLink>

          <!-- 管理区（仅管理员） -->
          <template v-if="authStore.isAdmin">
            <p class="text-xs text-gray-400 font-semibold px-3 pb-1 pt-4 hidden md:block">
              管理
            </p>
            <NuxtLink
              v-for="item in adminMenuItems"
              :key="item.to"
              :to="item.to"
              class="p-2.5 rounded-md flex flex-shrink-0 gap-3 whitespace-nowrap transition-colors items-center md:p-3 hover:bg-gray-200 dark:hover:bg-gray-700"
              active-class="bg-primary/10 text-primary font-semibold"
            >
              <div :class="item.icon" class="text-xl" aria-hidden="true" />
              <span>{{ item.label }}</span>
            </NuxtLink>
          </template>
        </nav>
      </aside>

      <!-- 内容区域：不再外包一层大卡片，由页面自己的卡片分区承载 -->
      <div class="flex-grow min-w-0">
        <slot />
      </div>
    </div>
  </main>
</template>
