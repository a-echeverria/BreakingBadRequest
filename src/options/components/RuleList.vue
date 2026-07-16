<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Rule } from '../../shared/types'
import RuleCard from './RuleCard.vue'

const props = defineProps<{ rules: Rule[]; groups: string[]; selectedIds: string[] }>()
const emit = defineEmits<{
  toggle: [id: string]
  edit: [rule: Rule]
  export: [rule: Rule]
  delete: [id: string]
  select: [id: string]
  selectMany: [payload: { ids: string[]; selected: boolean }]
  groupToggle: [payload: { group: string; active: boolean }]
  groupDelete: [group: string]
  reassign: [payload: { id: string; group: string }]
}>()

interface Group {
  name: string
  rules: Rule[]
}

const groupOf = (r: Rule) => r.group?.trim() ?? ''

// Named groups come straight from the persisted/derived list (already sorted), so empty
// groups still render as drop targets.
const namedGroups = computed<Group[]>(() =>
  props.groups.map((name) => ({ name, rules: props.rules.filter((r) => groupOf(r) === name) })),
)
const ungrouped = computed(() => props.rules.filter((r) => !groupOf(r)))
const hasGroups = computed(() => props.groups.length > 0)

const isSelected = (id: string) => props.selectedIds.includes(id)
const activeCount = (g: Group) => g.rules.filter((r) => r.isActive).length
const allActive = (g: Group) => g.rules.length > 0 && g.rules.every((r) => r.isActive)
const allSelected = (g: Group) => g.rules.length > 0 && g.rules.every((r) => isSelected(r.id))

// --- native drag & drop (move rules between groups / out to ungrouped) ---
const UNGROUPED_KEY = '__ungrouped__'
const dragOverKey = ref<string | null>(null)

function onDragStart(id: string, e: DragEvent) {
  if (!e.dataTransfer) return
  e.dataTransfer.setData('text/plain', id)
  e.dataTransfer.effectAllowed = 'move'
}
function onDrop(group: string, e: DragEvent) {
  dragOverKey.value = null
  const id = e.dataTransfer?.getData('text/plain')
  if (id) emit('reassign', { id, group })
}
</script>

<template>
  <div>
    <div v-if="rules.length === 0 && !hasGroups" class="py-16 text-center text-gray-400">
      <svg class="mx-auto mb-4 h-12 w-12 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
      <p class="text-lg font-medium">No rules yet</p>
      <p class="mt-1 text-sm">Click "New Rule" to create your first mock or request rule.</p>
    </div>

    <div v-else class="flex flex-col gap-6">
      <!-- Named groups: light-purple cards that double as drop targets -->
      <section
        v-for="group in namedGroups"
        :key="group.name"
        class="rounded-xl border bg-purple-50 p-4 transition-colors"
        :class="dragOverKey === group.name ? 'border-purple-400 ring-2 ring-purple-300' : 'border-purple-200'"
        @dragover.prevent="dragOverKey = group.name"
        @drop="onDrop(group.name, $event)"
      >
        <div class="mb-3 flex items-center gap-3 px-1">
          <input
            type="checkbox"
            :checked="allSelected(group)"
            :disabled="!group.rules.length"
            @change="emit('selectMany', { ids: group.rules.map((r) => r.id), selected: !allSelected(group) })"
            class="h-4 w-4 shrink-0 cursor-pointer accent-purple-600 disabled:cursor-not-allowed"
            :aria-label="`Select all in ${group.name}`"
          />
          <h3 class="text-sm font-semibold text-purple-800">{{ group.name }}</h3>
          <span class="rounded-full bg-purple-100 px-2 py-0.5 text-xs text-purple-600">
            {{ activeCount(group) }}/{{ group.rules.length }} active
          </span>
          <button
            v-if="group.rules.length"
            @click="emit('groupToggle', { group: group.name, active: !allActive(group) })"
            class="ml-auto relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none"
            :class="allActive(group) ? 'bg-green-500' : 'bg-gray-300'"
            :aria-label="allActive(group) ? 'Disable all in group' : 'Enable all in group'"
            :title="allActive(group) ? 'Disable all in group' : 'Enable all in group'"
          >
            <span
              class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
              :class="allActive(group) ? 'translate-x-4' : 'translate-x-0.5'"
            />
          </button>
          <button
            @click="emit('groupDelete', group.name)"
            :class="group.rules.length ? '' : 'ml-auto'"
            class="rounded p-1.5 text-purple-400 hover:bg-purple-100 hover:text-red-600"
            aria-label="Delete group"
            title="Delete group"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>

        <div class="flex flex-col gap-3">
          <div
            v-for="rule in group.rules"
            :key="rule.id"
            draggable="true"
            class="cursor-grab active:cursor-grabbing"
            @dragstart="onDragStart(rule.id, $event)"
            @dragend="dragOverKey = null"
          >
            <RuleCard
              :rule="rule"
              :selected="isSelected(rule.id)"
              @toggle="emit('toggle', $event)"
              @edit="emit('edit', $event)"
              @export="emit('export', $event)"
              @delete="emit('delete', $event)"
              @select="emit('select', $event)"
            />
          </div>
          <p v-if="!group.rules.length" class="rounded-lg border-2 border-dashed border-purple-200 py-4 text-center text-xs text-purple-400">
            Drag rules here to add them to this group.
          </p>
        </div>
      </section>

      <!-- Ungrouped bucket (plain card styling); also a drop target when groups exist -->
      <section
        v-if="hasGroups || ungrouped.length"
        class="flex flex-col gap-3 rounded-xl transition-colors"
        :class="dragOverKey === UNGROUPED_KEY ? 'ring-2 ring-purple-300 p-2' : ''"
        @dragover.prevent="hasGroups ? (dragOverKey = UNGROUPED_KEY) : undefined"
        @drop="onDrop('', $event)"
      >
        <h3 v-if="hasGroups" class="px-1 text-sm font-semibold text-gray-400">Ungrouped</h3>
        <div
          v-for="rule in ungrouped"
          :key="rule.id"
          draggable="true"
          class="cursor-grab active:cursor-grabbing"
          @dragstart="onDragStart(rule.id, $event)"
          @dragend="dragOverKey = null"
        >
          <RuleCard
            :rule="rule"
            :selected="isSelected(rule.id)"
            @toggle="emit('toggle', $event)"
            @edit="emit('edit', $event)"
            @export="emit('export', $event)"
            @delete="emit('delete', $event)"
            @select="emit('select', $event)"
          />
        </div>
        <p v-if="hasGroups && !ungrouped.length" class="rounded-lg border-2 border-dashed border-gray-200 py-6 text-center text-xs text-gray-400">
          Drag rules here to remove them from their group.
        </p>
      </section>
    </div>
  </div>
</template>
