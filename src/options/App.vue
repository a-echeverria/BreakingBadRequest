<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { Rule } from '../shared/types'
import { useRulesStore } from './stores/rules'
import { serializeRule, serializeRules, parseImportFile } from '../shared/importExport'
import RuleList from './components/RuleList.vue'
import RuleEditor from './components/RuleEditor.vue'
import GroupEditor from './components/GroupEditor.vue'

const store = useRulesStore()
const editorOpen = ref(false)
const editingRule = ref<Rule | null>(null)
const groupEditorOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const selectedIds = ref<string[]>([])

onMounted(() => store.loadRules())

function openNew() {
  editingRule.value = null
  editorOpen.value = true
}

function openEdit(rule: Rule) {
  editingRule.value = rule
  editorOpen.value = true
}

function closeEditor() {
  editorOpen.value = false
  editingRule.value = null
}

function handleSave(rule: Rule) {
  closeEditor()
  store.saveRule(rule)
}

async function handleDelete(id: string) {
  if (confirm('Delete this rule?')) {
    await store.deleteRule(id)
    selectedIds.value = selectedIds.value.filter((s) => s !== id)
  }
}

function download(json: string, filename: string) {
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function handleExport(rule: Rule) {
  const slug = (rule.name || 'rule').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()
  download(serializeRule(rule), `breakingbadrequest-${slug}.json`)
}

function exportSelected() {
  const chosen = store.rules.filter((r) => selectedIds.value.includes(r.id))
  if (!chosen.length) return
  download(serializeRules(chosen), `breakingbadrequest-rules.json`)
}

async function deleteSelected() {
  const n = selectedIds.value.length
  if (!n) return
  if (confirm(`Delete ${n} selected rule${n === 1 ? '' : 's'}?`)) {
    await store.deleteRules(selectedIds.value)
    selectedIds.value = []
  }
}

// --- selection ---
const allSelected = computed(
  () => store.rules.length > 0 && selectedIds.value.length === store.rules.length,
)

function toggleSelectAll() {
  selectedIds.value = allSelected.value ? [] : store.rules.map((r) => r.id)
}

function toggleSelect(id: string) {
  const i = selectedIds.value.indexOf(id)
  if (i >= 0) selectedIds.value.splice(i, 1)
  else selectedIds.value.push(id)
}

function selectMany({ ids, selected }: { ids: string[]; selected: boolean }) {
  if (selected) {
    selectedIds.value = [...new Set([...selectedIds.value, ...ids])]
  } else {
    const drop = new Set(ids)
    selectedIds.value = selectedIds.value.filter((id) => !drop.has(id))
  }
}

function clearSelection() {
  selectedIds.value = []
}

function handleGroupToggle({ group, active }: { group: string; active: boolean }) {
  store.setGroupActive(group, active)
}

async function handleCreateGroup(name: string) {
  try {
    await store.createGroup(name)
    groupEditorOpen.value = false
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Failed to create group.')
  }
}

async function handleGroupDelete(group: string) {
  const count = store.rules.filter((r) => (r.group?.trim() ?? '') === group).length
  const warning = count
    ? `Delete group "${group}"? Its ${count} rule${count === 1 ? '' : 's'} will become ungrouped (the rules are kept).`
    : `Delete group "${group}"?`
  if (confirm(warning)) await store.deleteGroup(group)
}

function handleReassign({ id, group }: { id: string; group: string }) {
  store.setRuleGroup(id, group)
}

function triggerImport() {
  fileInput.value?.click()
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    await store.importRules(parseImportFile(text))
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Failed to import rules.')
  } finally {
    input.value = ''
  }
}
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <header class="border-b bg-white px-6 py-4 shadow-sm">
      <div class="mx-auto flex max-w-3xl items-center justify-between">
        <div class="flex items-center gap-3">
          <img src="/icons/icon48.png" alt="" class="h-8 w-8 rounded" />
          <span class="text-xl font-bold text-gray-900">BreakingBadRequest</span>
          <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">{{ store.rules.length }} rules</span>
        </div>
        <div class="flex items-center gap-4">
          <label class="flex items-center gap-2 cursor-pointer">
            <span class="text-sm text-gray-600">{{ store.globalEnabled ? 'Enabled' : 'Disabled' }}</span>
            <button
              @click="store.toggleGlobal"
              class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors"
              :class="store.globalEnabled ? 'bg-green-500' : 'bg-gray-300'"
              :aria-label="store.globalEnabled ? 'Disable extension' : 'Enable extension'"
            >
              <span class="inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform"
                :class="store.globalEnabled ? 'translate-x-5' : 'translate-x-0.5'" />
            </button>
          </label>
          <button @click="triggerImport" class="rounded-lg border px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">
            Import
          </button>
          <input
            ref="fileInput"
            type="file"
            accept="application/json,.json"
            class="hidden"
            @change="handleImportFile"
          />
          <button @click="groupEditorOpen = true" class="rounded-lg border border-purple-200 px-4 py-2 text-sm font-medium text-purple-700 hover:bg-purple-50">
            + New Group
          </button>
          <button @click="openNew" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            + New Rule
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-6 py-8">
      <div v-if="store.loading" class="py-16 text-center text-gray-400">Loading...</div>
      <template v-else>
        <!-- Selection toolbar -->
        <div v-if="store.rules.length" class="mb-4 flex items-center gap-3 rounded-lg border bg-white px-4 py-2 shadow-sm">
          <label class="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" :checked="allSelected" @change="toggleSelectAll" class="h-4 w-4 cursor-pointer accent-blue-600" />
            Select all
          </label>
          <template v-if="selectedIds.length">
            <span class="text-sm font-medium text-gray-700">{{ selectedIds.length }} selected</span>
            <div class="ml-auto flex items-center gap-2">
              <button @click="exportSelected" class="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">
                Export selected
              </button>
              <button @click="deleteSelected" class="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50">
                Delete selected
              </button>
              <button @click="clearSelection" class="rounded-lg border px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
                Clear
              </button>
            </div>
          </template>
        </div>

        <RuleList
          :rules="store.rules"
          :groups="store.groupNames"
          :selected-ids="selectedIds"
          @toggle="store.toggleRule"
          @edit="openEdit"
          @export="handleExport"
          @delete="handleDelete"
          @select="toggleSelect"
          @select-many="selectMany"
          @group-toggle="handleGroupToggle"
          @group-delete="handleGroupDelete"
          @reassign="handleReassign"
        />
      </template>
    </main>

    <RuleEditor
      :open="editorOpen"
      :rule="editingRule"
      :groups="store.groupNames"
      @save="handleSave"
      @close="closeEditor"
    />

    <GroupEditor
      :open="groupEditorOpen"
      :existing="store.groupNames"
      @create="handleCreateGroup"
      @close="groupEditorOpen = false"
    />
  </div>
</template>
