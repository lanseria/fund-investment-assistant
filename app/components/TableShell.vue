<script setup lang="ts">
/**
 * 表格外壳：统一卡片圆角与横向滚动，避免窄屏裁切。
 * 宽表请给内部 table 设置 min-w-*，并在小屏可横向滑动。
 */
</script>

<template>
  <div class="card overflow-hidden">
    <div class="overflow-x-auto">
      <slot />
    </div>
  </div>
</template>
