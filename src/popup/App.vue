<script setup lang="ts">
import { ref, onMounted } from 'vue'
import browser from 'webextension-polyfill'
import { getRules, getGlobalEnabled, setGlobalEnabled } from '../shared/storage'

const globalEnabled = ref(true)
const activeCount = ref(0)

onMounted(async () => {
  const [rules, enabled] = await Promise.all([getRules(), getGlobalEnabled()])
  globalEnabled.value = enabled
  activeCount.value = rules.filter((r) => r.isActive).length
})

async function toggle() {
  globalEnabled.value = !globalEnabled.value
  await setGlobalEnabled(globalEnabled.value)
}

function openOptions() {
  browser.runtime.openOptionsPage()
}
</script>

<template>
  <div class="w-72 bg-white p-4">
    <div class="mb-4 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <img src="/icons/icon32.png" alt="" class="h-6 w-6 rounded" />
        <span class="font-bold text-gray-900">BreakingBadRequest</span>
      </div>
      <button
        @click="toggle"
        class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
        :class="globalEnabled ? 'bg-green-500' : 'bg-gray-300'"
        :aria-label="globalEnabled ? 'Disable' : 'Enable'"
      >
        <span
          class="inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform"
          :class="globalEnabled ? 'translate-x-5' : 'translate-x-0.5'"
        />
      </button>
    </div>

    <p class="mb-4 text-sm text-gray-500">
      <span class="font-semibold text-gray-700">{{ activeCount }}</span> active rule{{ activeCount !== 1 ? 's' : '' }}
      &nbsp;&middot;&nbsp;
      <span :class="globalEnabled ? 'text-green-600' : 'text-gray-400'">{{ globalEnabled ? 'Intercepting' : 'Paused' }}</span>
    </p>

    <button
      @click="openOptions"
      class="w-full rounded-lg border px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
    >
      Open Settings
    </button>
  </div>
</template>
