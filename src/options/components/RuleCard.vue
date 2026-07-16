<script setup lang="ts">
import type { Rule } from '../../shared/types'

const props = defineProps<{ rule: Rule; selected?: boolean }>()
const emit = defineEmits<{
  toggle: [id: string]
  edit: [rule: Rule]
  export: [rule: Rule]
  delete: [id: string]
  select: [id: string]
}>()

const TYPE_LABELS: Record<Rule['type'], string> = {
  mock: 'Response',
  request: 'Request',
}
const TYPE_COLORS: Record<Rule['type'], string> = {
  mock: 'bg-blue-500',
  request: 'bg-green-500',
}
</script>

<template>
  <div
    class="flex items-center gap-4 rounded-lg border bg-white p-4 shadow-sm transition-opacity"
    :class="[!rule.isActive ? 'opacity-50' : '', selected ? 'ring-2 ring-blue-400' : '']"
  >
    <!-- Selection checkbox -->
    <input
      type="checkbox"
      :checked="selected"
      @change="emit('select', rule.id)"
      class="h-4 w-4 shrink-0 cursor-pointer accent-blue-600"
      aria-label="Select rule"
    />

    <!-- Type badge -->
    <span
      class="shrink-0 rounded px-2 py-0.5 text-xs font-semibold uppercase text-white"
      :class="TYPE_COLORS[rule.type]"
    >
      {{ TYPE_LABELS[rule.type] }}
    </span>

    <!-- Info -->
    <div class="min-w-0 flex-1">
      <p class="truncate font-semibold text-gray-800">{{ rule.name || '(unnamed)' }}</p>
      <p class="truncate text-sm text-gray-500 font-mono">{{ rule.urlPattern }}</p>
      <p class="text-xs text-gray-400 mt-0.5">
        <span v-if="rule.type === 'mock'">
          {{ rule.mock?.method }} · {{ rule.mock?.statusCode }}
          <span v-if="rule.mock?.headers?.length"> · {{ rule.mock.headers.length }} header</span>
        </span>
        <span v-else-if="rule.type === 'request'">
          {{ rule.request?.method === 'KEEP' || !rule.request?.method ? 'any method' : rule.request?.method }}
          <span v-if="rule.request?.queryParams?.length"> · {{ rule.request.queryParams.length }} query</span>
          <span v-if="rule.request?.requestHeaders?.length"> · {{ rule.request.requestHeaders.length }} header</span>
          <span v-if="rule.request?.delay"> · {{ rule.request.delay }}ms</span>
        </span>
      </p>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-2 shrink-0">
      <!-- Active toggle -->
      <button
        @click="emit('toggle', rule.id)"
        class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none"
        :class="rule.isActive ? 'bg-green-500' : 'bg-gray-300'"
        :aria-label="rule.isActive ? 'Disable rule' : 'Enable rule'"
      >
        <span
          class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
          :class="rule.isActive ? 'translate-x-4' : 'translate-x-0.5'"
        />
      </button>

      <button
        @click="emit('edit', rule)"
        class="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
        aria-label="Edit rule"
      >
        <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      </button>

      <button
        @click="emit('export', rule)"
        class="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
        aria-label="Export rule"
      >
        <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </button>

      <button
        @click="emit('delete', rule.id)"
        class="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
        aria-label="Delete rule"
      >
        <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
    </div>
  </div>
</template>
