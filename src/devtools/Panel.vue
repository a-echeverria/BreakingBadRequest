<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import browser from 'webextension-polyfill'
import type { MockLogEntry } from '../shared/types'

const entries = ref<MockLogEntry[]>([])
const selectedId = ref<string | null>(null)
const filter = ref('')

const seen = new Set<string>()
let port: browser.Runtime.Port | null = null
let closed = false
let reconnectTimer: ReturnType<typeof setTimeout> | undefined

const filtered = computed(() => {
  const q = filter.value.trim().toLowerCase()
  if (!q) return entries.value
  return entries.value.filter(
    (e) => e.url.toLowerCase().includes(q) || e.ruleName.toLowerCase().includes(q)
  )
})

const selected = computed(() => entries.value.find((e) => e.id === selectedId.value) ?? null)

function isRequestEntry(e: MockLogEntry): boolean {
  return e.entryType === 'request'
}

const selectedIsRequest = computed(() => (selected.value ? isRequestEntry(selected.value) : false))

const prettyBody = computed(() => {
  const body = selected.value?.responseBody ?? ''
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
})

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString()
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname + u.search
  } catch {
    return url
  }
}

function methodClass(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'bg-green-100 text-green-700'
    case 'POST':
      return 'bg-blue-100 text-blue-700'
    case 'PUT':
    case 'PATCH':
      return 'bg-amber-100 text-amber-700'
    case 'DELETE':
      return 'bg-red-100 text-red-700'
    default:
      return 'bg-gray-100 text-gray-600'
  }
}

function statusClass(status: number): string {
  if (status >= 200 && status < 300) return 'text-green-600'
  if (status >= 400) return 'text-red-600'
  return 'text-amber-600'
}

function addEntry(entry: MockLogEntry) {
  if (seen.has(entry.id)) return
  seen.add(entry.id)
  entries.value.push(entry)
}

function clear() {
  entries.value = []
  seen.clear()
  selectedId.value = null
}

function connect() {
  const tabId = browser.devtools.inspectedWindow.tabId
  port = browser.runtime.connect({ name: 'wobb-devtools' })

  port.onMessage.addListener((message: unknown) => {
    const msg = message as { type?: string; entry?: MockLogEntry; entries?: MockLogEntry[] }
    if (msg.type === 'BACKLOG' && msg.entries) {
      // Merge by id (don't overwrite): a background restart replays its buffer,
      // which may be empty even though we already have entries.
      msg.entries.forEach(addEntry)
    } else if (msg.type === 'MOCK_LOG' && msg.entry) {
      addEntry(msg.entry)
    } else if (msg.type === 'NAVIGATED') {
      clear()
    }
  })

  port.onDisconnect.addListener(() => {
    port = null
    // The MV3 background event page suspends when idle, dropping the port.
    // Reconnect so the panel keeps receiving mocks without reopening DevTools.
    if (!closed) reconnectTimer = setTimeout(connect, 500)
  })

  port.postMessage({ type: 'INIT', tabId })
}

onMounted(connect)

onUnmounted(() => {
  closed = true
  if (reconnectTimer) clearTimeout(reconnectTimer)
  port?.disconnect()
  port = null
})
</script>

<template>
  <div class="flex h-full flex-col bg-white text-sm text-gray-900">
    <!-- Toolbar -->
    <header class="flex items-center gap-3 border-b bg-gray-50 px-3 py-2">
      <button
        @click="clear"
        class="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
        title="Clear log"
      >
        Clear
      </button>
      <input
        v-model="filter"
        type="text"
        placeholder="Filter by URL or rule name"
        class="w-64 rounded border border-gray-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
      />
      <span class="ml-auto text-xs text-gray-400">
        {{ filtered.length }} intercepted {{ filtered.length === 1 ? 'request' : 'requests' }}
      </span>
    </header>

    <!-- Body: list + detail -->
    <div class="flex min-h-0 flex-1">
      <!-- List -->
      <div class="min-w-0 flex-1 overflow-auto" :class="selected ? 'max-w-[55%] border-r' : ''">
        <div v-if="filtered.length === 0" class="p-6 text-center text-gray-400">
          No intercepted requests yet. Requests matching an active mock or request rule will appear here.
        </div>
        <table v-else class="w-full border-collapse">
          <thead class="sticky top-0 bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th class="px-3 py-1.5 font-medium">Time</th>
              <th class="px-3 py-1.5 font-medium">Method</th>
              <th class="px-3 py-1.5 font-medium">Status</th>
              <th class="px-3 py-1.5 font-medium">Rule</th>
              <th class="px-3 py-1.5 font-medium">URL</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="entry in filtered"
              :key="entry.id"
              @click="selectedId = entry.id"
              class="cursor-pointer border-b border-gray-100 hover:bg-blue-50"
              :class="entry.id === selectedId ? 'bg-blue-50' : ''"
            >
              <td class="whitespace-nowrap px-3 py-1.5 text-xs text-gray-500">{{ formatTime(entry.timestamp) }}</td>
              <td class="px-3 py-1.5">
                <span class="rounded px-1.5 py-0.5 text-xs font-semibold" :class="methodClass(entry.method)">
                  {{ entry.method }}
                </span>
              </td>
              <td class="px-3 py-1.5 text-xs font-semibold">
                <span v-if="isRequestEntry(entry)" class="rounded bg-green-100 px-1.5 py-0.5 text-green-700">modified</span>
                <span v-else :class="statusClass(entry.statusCode)">{{ entry.statusCode }}</span>
              </td>
              <td class="max-w-[10rem] truncate px-3 py-1.5 text-xs text-gray-700" :title="entry.ruleName">
                {{ entry.ruleName }}
              </td>
              <td class="max-w-0 truncate px-3 py-1.5 font-mono text-xs text-gray-600" :title="entry.url">
                {{ shortUrl(entry.url) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Detail -->
      <aside v-if="selected" class="flex w-[45%] min-w-0 flex-col overflow-auto">
        <div class="flex items-center justify-between border-b bg-gray-50 px-3 py-2">
          <span class="text-xs font-semibold text-gray-600">{{ selectedIsRequest ? 'Modified request' : 'Mocked response' }}</span>
          <button
            @click="selectedId = null"
            class="rounded px-2 text-lg leading-none text-gray-400 hover:text-gray-700"
            title="Close"
          >
            ×
          </button>
        </div>
        <dl class="space-y-2 border-b px-3 py-3 text-xs">
          <div>
            <dt class="text-gray-400">URL</dt>
            <dd class="break-all font-mono text-gray-800">{{ selected.url }}</dd>
          </div>
          <div class="flex gap-6">
            <div>
              <dt class="text-gray-400">Method</dt>
              <dd class="font-mono">{{ selected.method }}</dd>
            </div>
            <div v-if="!selectedIsRequest">
              <dt class="text-gray-400">Status</dt>
              <dd class="font-mono" :class="statusClass(selected.statusCode)">{{ selected.statusCode }}</dd>
            </div>
            <div v-if="selected.delay">
              <dt class="text-gray-400">Delay</dt>
              <dd class="font-mono">{{ selected.delay }} ms</dd>
            </div>
            <div>
              <dt class="text-gray-400">Via</dt>
              <dd class="font-mono uppercase">{{ selected.source }}</dd>
            </div>
          </div>
          <div>
            <dt class="text-gray-400">Rule</dt>
            <dd class="text-gray-800">{{ selected.ruleName }}</dd>
          </div>
        </dl>
        <div class="min-h-0 flex-1 px-3 py-3">
          <template v-if="selectedIsRequest">
            <div class="mb-1 text-xs text-gray-400">Modifications</div>
            <ul v-if="selected.modifications?.length" class="space-y-1">
              <li v-for="(m, i) in selected.modifications" :key="i" class="rounded bg-gray-50 px-2 py-1 font-mono text-xs text-gray-800">{{ m }}</li>
            </ul>
            <p v-else class="text-xs italic text-gray-400">No changes recorded.</p>
          </template>
          <template v-else>
            <div class="mb-1 text-xs text-gray-400">Response headers</div>
            <ul v-if="selected.headers?.length" class="mb-3 space-y-1">
              <li v-for="(h, i) in selected.headers" :key="i" class="rounded bg-gray-50 px-2 py-1 font-mono text-xs text-gray-800">{{ h.name }}: {{ h.value }}</li>
            </ul>
            <dl v-else class="mb-3">
              <dd class="rounded bg-gray-50 px-2 py-1 font-mono text-xs text-gray-800">Content-Type: {{ selected.contentType }}</dd>
            </dl>
            <div class="mb-1 text-xs text-gray-400">Response body</div>
            <pre class="overflow-auto whitespace-pre-wrap break-all rounded bg-gray-50 p-2 font-mono text-xs text-gray-800">{{ prettyBody }}</pre>
          </template>
        </div>
      </aside>
    </div>
  </div>
</template>
