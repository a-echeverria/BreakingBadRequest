<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'

const props = defineProps<{ open: boolean; existing: string[] }>()
const emit = defineEmits<{ create: [name: string]; close: [] }>()

const name = ref('')
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

watch(
  () => props.open,
  (open) => {
    if (open) {
      name.value = ''
      error.value = ''
      nextTick(() => input.value?.focus())
    }
  },
)

function submit() {
  const clean = name.value.trim()
  if (!clean) {
    error.value = 'Group name cannot be empty.'
    return
  }
  if (props.existing.some((g) => g.toLowerCase() === clean.toLowerCase())) {
    error.value = `A group named "${clean}" already exists.`
    return
  }
  emit('create', clean)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-24 px-4"
      @click.self="emit('close')"
    >
      <div class="w-full max-w-sm rounded-xl bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b px-5 py-3">
          <h2 class="text-base font-semibold text-gray-800">New Group</h2>
          <button @click="emit('close')" class="rounded p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <form @submit.prevent="submit" class="px-5 py-4">
          <label class="block text-sm font-medium text-gray-700 mb-1">Group name</label>
          <input
            ref="input"
            v-model="name"
            type="text"
            placeholder="e.g. Checkout flow"
            class="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            @input="error = ''"
          />
          <p v-if="error" class="mt-1.5 text-xs text-red-600">{{ error }}</p>
          <div class="mt-4 flex justify-end gap-3">
            <button type="button" @click="emit('close')" class="rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="submit" class="rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700">Create</button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
