<script setup lang="ts">
import type { Rule } from '../../shared/types'
import RuleCard from './RuleCard.vue'

defineProps<{ rules: Rule[] }>()
const emit = defineEmits<{
  toggle: [id: string]
  edit: [rule: Rule]
  export: [rule: Rule]
  delete: [id: string]
}>()
</script>

<template>
  <div>
    <div v-if="rules.length === 0" class="py-16 text-center text-gray-400">
      <svg class="mx-auto mb-4 h-12 w-12 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
      <p class="text-lg font-medium">No rules yet</p>
      <p class="mt-1 text-sm">Click "New Rule" to create your first mock or header rule.</p>
    </div>

    <div v-else class="flex flex-col gap-3">
      <RuleCard
        v-for="rule in rules"
        :key="rule.id"
        :rule="rule"
        @toggle="emit('toggle', $event)"
        @edit="emit('edit', $event)"
        @export="emit('export', $event)"
        @delete="emit('delete', $event)"
      />
    </div>
  </div>
</template>
