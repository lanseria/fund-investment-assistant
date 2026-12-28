<script setup lang="ts">
const color = useColorMode()

useHead({
  meta: [
    {
      id: 'theme-color',
      name: 'theme-color',
      content: () => color.value === 'dark'
        ? '#222222'
        : '#ffffff',
    },
  ],
})

function toggleDark() {
  color.preference = color.value === 'dark'
    ? 'light'
    : 'dark'
}
</script>

<template>
  <button
    type="button"
    class="p-2 icon-btn"
    :aria-label="color.value === 'dark' ? '切换亮色模式' : '切换深色模式'"
    :title="color.value === 'dark' ? '切换亮色模式' : '切换深色模式'"
    @click="toggleDark"
  >
    <div class="i-carbon-sun dark:i-carbon-moon" aria-hidden="true" />
  </button>
</template>
