<script setup lang="ts">
const emit = defineEmits(['submit', 'cancel'])

const formData = reactive({
  username: '',
  password: '',
  role: 'user' as 'user' | 'admin',
})

const roleOptions = [
  { value: 'user', label: 'User' },
  { value: 'admin', label: 'Admin' },
]

const canSubmit = computed(() => formData.username.length >= 3 && formData.password.length >= 6)

function handleSubmit() {
  if (canSubmit.value)
    emit('submit', { ...formData })
}
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <div class="space-y-4">
      <!-- 用户名 -->
      <FormField id="username" label="用户名" required hint="至少3个字符">
        <input
          id="username"
          v-model="formData.username"
          type="text"
          placeholder="至少3个字符"
          class="input-base"
          required
        >
      </FormField>

      <!-- 密码 -->
      <FormField id="password" label="密码" required hint="至少6个字符">
        <input
          id="password"
          v-model="formData.password"
          type="password"
          placeholder="至少6个字符"
          class="input-base"
          required
        >
      </FormField>

      <!-- 角色 -->
      <FormField id="role" label="角色" required>
        <CustomSelect
          id="role"
          v-model="formData.role"
          :options="roleOptions"
          aria-label="角色"
        />
      </FormField>
    </div>

    <!-- 表单操作按钮 -->
    <div class="mt-6 flex gap-3 justify-end">
      <button
        type="button"
        class="btn btn-secondary"
        @click="emit('cancel')"
      >
        取消
      </button>
      <button
        type="submit"
        class="btn"
        :disabled="!canSubmit"
      >
        确认添加
      </button>
    </div>
  </form>
</template>
