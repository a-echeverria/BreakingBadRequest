<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { Rule, HeaderAction } from '../../shared/types'
import JsonEditor from './JsonEditor.vue'
const props = defineProps<{ rule: Rule | null; open: boolean; groups?: string[] }>()
const emit = defineEmits<{ save: [rule: Rule]; close: [] }>()
const form = ref<Rule>(emptyRule())
function emptyRequest() {
  return { method: 'KEEP' as const, queryParams: [], urlFind: '', urlReplace: '', urlFindRegex: false, requestHeaders: [], body: '', replaceBody: false, delay: undefined }
}
function emptyRule(): Rule {
  const now = Date.now()
  return { id: now.toString(), name: '', urlPattern: '', isActive: true, type: 'mock',
    createdAt: now, updatedAt: now, group: '',
    mock: { method: 'GET', statusCode: 200, responseBody: '{}', contentType: 'application/json', headers: [] },
    request: emptyRequest() }
}
// Re-key on `open` too: opening "New Rule" right after saving one leaves
// props.rule at null → null (no change), so a rule-only watcher wouldn't
// re-run and the form would keep the just-created rule (same id → an edit).
watch([() => props.open, () => props.rule], ([open]) => {
  if (!open) return
  const r = props.rule
  if (r) {
    form.value = JSON.parse(JSON.stringify(r))
    if (form.value.mock && !form.value.mock.headers) form.value.mock.headers = []
    if (!form.value.request) form.value.request = emptyRequest()
    if (form.value.group == null) form.value.group = ''
    normalizeOps(form.value)
  } else {
    form.value = emptyRule()
  }
}, { immediate: true })

// Legacy rules may carry the removed 'add' operation; treat it as 'set'.
function normalizeOps(r: Rule) {
  const fix = (ops?: { operation: HeaderAction['operation'] }[]) => {
    for (const o of ops ?? []) if ((o.operation as string) === 'add') o.operation = 'set'
  }
  fix(r.mock?.headers)
  fix(r.request?.requestHeaders)
  fix(r.request?.queryParams)
}
function addMockHeader() { form.value.mock!.headers!.push({ name: '', value: '', operation: 'set' }) }
function removeMockHeader(i: number) { form.value.mock!.headers!.splice(i, 1) }
function addQP() { form.value.request!.queryParams!.push({ name: '', value: '', operation: 'set' }) }
function removeQP(i: number) { form.value.request!.queryParams!.splice(i, 1) }
function addReqHeader() { form.value.request!.requestHeaders!.push({ name: '', value: '', operation: 'set' }) }
function removeReqHeader(i: number) { form.value.request!.requestHeaders!.splice(i, 1) }
function handleSave() { form.value.updatedAt = Date.now(); emit('save', JSON.parse(JSON.stringify(form.value))) }
function closeModal() { emit('close') }
const isMock = computed(() => form.value.type === 'mock')
const isRequest = computed(() => form.value.type === 'request')
const METHODS = ['GET','POST','PUT','DELETE','PATCH','*']
const REQ_METHODS = ['KEEP','GET','POST','PUT','DELETE','PATCH']
const OPS: { value: HeaderAction['operation']; label: string }[] = [
  { value: 'set', label: 'Set (override or add)' }, { value: 'remove', label: 'Remove' }
]
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-16 px-4" @click.self="closeModal">
      <div class="flex w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl max-h-[80vh]">
        <div class="flex shrink-0 items-center justify-between border-b px-6 py-4">
          <h2 class="text-lg font-semibold text-gray-800">{{ rule ? 'Edit Rule' : 'New Rule' }}</h2>
          <button @click="closeModal" class="rounded p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <form @submit.prevent="handleSave" class="flex min-h-0 flex-1 flex-col">
          <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input v-model="form.name" type="text" placeholder="e.g. Mock user profile" class="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Group <span class="font-normal text-gray-400">(optional)</span></label>
              <select
                v-model="form.group"
                :disabled="!(props.groups?.length)"
                class="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
              >
                <option value="">(No group)</option>
                <option v-for="g in props.groups ?? []" :key="g" :value="g">{{ g }}</option>
              </select>
              <p v-if="!(props.groups?.length)" class="mt-1 text-xs text-gray-400">No groups yet — create one first.</p>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">URL Pattern</label>
            <input v-model="form.urlPattern" type="text" placeholder="*/api/users*" required class="w-full rounded-lg border px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"/>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Rule Type</label>
            <div class="flex gap-4">
              <label class="flex items-center gap-2 cursor-pointer"><input type="radio" v-model="form.type" value="mock" class="accent-blue-500"/><span class="text-sm">Mock Response</span></label>
              <label class="flex items-center gap-2 cursor-pointer"><input type="radio" v-model="form.type" value="request" class="accent-green-500"/><span class="text-sm">Modify Request</span></label>
            </div>
          </div>
          <template v-if="isMock && form.mock">
            <div class="rounded-lg border border-blue-100 bg-blue-50 p-4 space-y-4">
              <h3 class="text-sm font-semibold text-blue-700">Mock Response</h3>
              <div class="grid grid-cols-3 gap-3">
                <div><label class="block text-xs font-medium text-gray-600 mb-1">Method</label>
                  <select v-model="form.mock.method" class="w-full rounded border px-2 py-1.5 text-sm">
                    <option v-for="m in METHODS" :key="m" :value="m">{{ m }}</option>
                  </select></div>
                <div><label class="block text-xs font-medium text-gray-600 mb-1">Status Code</label>
                  <input v-model.number="form.mock.statusCode" type="number" min="100" max="599" class="w-full rounded border px-2 py-1.5 text-sm"/></div>
                <div><label class="block text-xs font-medium text-gray-600 mb-1">Delay (ms)</label>
                  <input v-model.number="form.mock.delay" type="number" min="0" placeholder="0" class="w-full rounded border px-2 py-1.5 text-sm"/></div>
              </div>
              <div><label class="block text-xs font-medium text-gray-600 mb-1">Content Type</label>
                <input v-model="form.mock.contentType" type="text" class="w-full rounded border px-2 py-1.5 text-sm font-mono"/></div>

              <!-- Response headers -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold uppercase tracking-wide text-gray-500">Response Headers</span>
                  <button type="button" @click="addMockHeader" class="rounded px-2 py-0.5 text-xs bg-blue-100 text-blue-700 hover:bg-blue-200">+ Add</button>
                </div>
                <div v-for="(h, i) in form.mock.headers" :key="i" class="flex gap-2 mb-2">
                  <input v-model="h.name" placeholder="Header name" class="flex-1 rounded border px-2 py-1.5 text-sm"/>
                  <input v-model="h.value" placeholder="Value" :disabled="h.operation === 'remove'" class="flex-1 rounded border px-2 py-1.5 text-sm disabled:bg-gray-100"/>
                  <select v-model="h.operation" class="rounded border px-2 py-1.5 text-sm">
                    <option v-for="op in OPS" :key="op.value" :value="op.value">{{ op.label }}</option>
                  </select>
                  <button type="button" @click="removeMockHeader(i)" class="rounded p-1.5 text-gray-400 hover:text-red-500"><svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
                </div>
                <p v-if="!form.mock.headers?.length" class="text-xs text-gray-400 italic">No response headers yet.</p>
              </div>

              <div><label class="block text-xs font-medium text-gray-600 mb-1">Response Body (JSON)</label>
                <JsonEditor v-model="form.mock.responseBody" min-height="9rem" accent="blue" /></div>
            </div>
          </template>
          <template v-if="isRequest && form.request">
            <div class="rounded-lg border border-green-100 bg-green-50 p-4 space-y-4">
              <h3 class="text-sm font-semibold text-green-700">Modify Request</h3>
              <div class="grid grid-cols-2 gap-3">
                <div><label class="block text-xs font-medium text-gray-600 mb-1">Method</label>
                  <select v-model="form.request.method" class="w-full rounded border px-2 py-1.5 text-sm">
                    <option v-for="m in REQ_METHODS" :key="m" :value="m">{{ m === 'KEEP' ? 'Keep original' : m }}</option>
                  </select></div>
                <div><label class="block text-xs font-medium text-gray-600 mb-1">Delay (ms)</label>
                  <input v-model.number="form.request.delay" type="number" min="0" placeholder="0" class="w-full rounded border px-2 py-1.5 text-sm"/></div>
              </div>

              <!-- Query params -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold uppercase tracking-wide text-gray-500">Query Parameters</span>
                  <button type="button" @click="addQP" class="rounded px-2 py-0.5 text-xs bg-green-100 text-green-700 hover:bg-green-200">+ Add</button>
                </div>
                <div v-for="(q, i) in form.request.queryParams" :key="i" class="flex gap-2 mb-2">
                  <input v-model="q.name" placeholder="Param name" class="flex-1 rounded border px-2 py-1.5 text-sm"/>
                  <input v-model="q.value" placeholder="Value" :disabled="q.operation === 'remove'" class="flex-1 rounded border px-2 py-1.5 text-sm disabled:bg-gray-100"/>
                  <select v-model="q.operation" class="rounded border px-2 py-1.5 text-sm">
                    <option v-for="op in OPS" :key="op.value" :value="op.value">{{ op.label }}</option>
                  </select>
                  <button type="button" @click="removeQP(i)" class="rounded p-1.5 text-gray-400 hover:text-red-500"><svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
                </div>
                <p v-if="!form.request.queryParams?.length" class="text-xs text-gray-400 italic">No query param operations yet.</p>
              </div>

              <!-- URL find/replace -->
              <div>
                <span class="text-xs font-semibold uppercase tracking-wide text-gray-500">URL Find / Replace</span>
                <div class="flex gap-2 mt-2">
                  <input v-model="form.request.urlFind" placeholder="Find in URL" class="flex-1 rounded border px-2 py-1.5 text-sm font-mono"/>
                  <input v-model="form.request.urlReplace" placeholder="Replace with" class="flex-1 rounded border px-2 py-1.5 text-sm font-mono"/>
                </div>
                <label class="mt-1.5 flex items-center gap-2 text-xs text-gray-600"><input type="checkbox" v-model="form.request.urlFindRegex" class="accent-green-500"/> Treat find as regex</label>
              </div>

              <!-- Request headers -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold uppercase tracking-wide text-gray-500">Request Headers</span>
                  <button type="button" @click="addReqHeader" class="rounded px-2 py-0.5 text-xs bg-green-100 text-green-700 hover:bg-green-200">+ Add</button>
                </div>
                <div v-for="(h, i) in form.request.requestHeaders" :key="i" class="flex gap-2 mb-2">
                  <input v-model="h.name" placeholder="Header name" class="flex-1 rounded border px-2 py-1.5 text-sm"/>
                  <input v-model="h.value" placeholder="Value" :disabled="h.operation === 'remove'" class="flex-1 rounded border px-2 py-1.5 text-sm disabled:bg-gray-100"/>
                  <select v-model="h.operation" class="rounded border px-2 py-1.5 text-sm">
                    <option v-for="op in OPS" :key="op.value" :value="op.value">{{ op.label }}</option>
                  </select>
                  <button type="button" @click="removeReqHeader(i)" class="rounded p-1.5 text-gray-400 hover:text-red-500"><svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg></button>
                </div>
                <p v-if="!form.request.requestHeaders?.length" class="text-xs text-gray-400 italic">No request headers yet.</p>
                <p class="text-xs text-gray-400 italic mt-1">Note: browser-forbidden headers (Origin, Referer, Cookie…) can't be set from the page and will be ignored.</p>
              </div>

              <!-- Body -->
              <div>
                <label class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1"><input type="checkbox" v-model="form.request.replaceBody" class="accent-green-500"/> Replace request body</label>
                <JsonEditor v-model="form.request.body" :disabled="!form.request.replaceBody" min-height="7.5rem" accent="green" placeholder="New request body" />
              </div>
            </div>
          </template>
          </div>
          <div class="flex shrink-0 justify-end gap-3 border-t px-6 py-4">
            <button type="button" @click="closeModal" class="rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
            <button type="submit" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Save Rule</button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
