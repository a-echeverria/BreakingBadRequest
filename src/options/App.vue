<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { Rule } from '../shared/types'
import { useRulesStore } from './stores/rules'
import { serializeRule, parseImportFile } from '../shared/importExport'
import RuleList from './components/RuleList.vue'
import RuleEditor from './components/RuleEditor.vue'

const store = useRulesStore()
const editorOpen = ref(false)
const editingRule = ref<Rule | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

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
  if (confirm('Delete this rule?')) await store.deleteRule(id)
}

function handleExport(rule: Rule) {
  const json = serializeRule(rule)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const slug = (rule.name || 'rule').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()
  const a = document.createElement('a')
  a.href = url
  a.download = `breakingbadrequest-${slug}.json`
  a.click()
  URL.revokeObjectURL(url)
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
          <button @click="openNew" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            + New Rule
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-6 py-8">
      <div v-if="store.loading" class="py-16 text-center text-gray-400">Loading...</div>
      <RuleList
        v-else
        :rules="store.rules"
        @toggle="store.toggleRule"
        @edit="openEdit"
        @export="handleExport"
        @delete="handleDelete"
      />
    </main>

    <RuleEditor
      :open="editorOpen"
      :rule="editingRule"
      @save="handleSave"
      @close="closeEditor"
    />
  </div>
</template>
