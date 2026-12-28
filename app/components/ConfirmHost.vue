<script setup lang="ts">
import DangerConfirm from '~/components/DangerConfirm.vue'

/**
 * 全局确认框宿主：渲染 useConfirm() 的状态，挂载在 app.vue。
 */
const { state, settle } = useConfirm()

function handleOpenChange(open: boolean) {
  if (!open)
    settle(false)
}
</script>

<template>
  <DangerConfirm
    :open="state.open"
    :title="state.title"
    :message="state.message"
    :impacts="state.impacts"
    :confirm-text="state.confirmText"
    :confirm-label="state.confirmLabel"
    @update:open="handleOpenChange"
    @confirm="settle(true)"
  />
</template>
