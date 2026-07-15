import browser from 'webextension-polyfill'
import type { MockLogEntry } from '../shared/types'

// Routes mocked-request logs from content scripts to the DevTools panel of the
// matching tab. Mocking itself happens entirely in the page (see the injected
// interceptor); the background is only a message router + per-tab buffer.

const BUFFER_CAP = 500

// Recent mock logs per tab, so a panel opened after page load still gets a backlog.
const buffers = new Map<number, MockLogEntry[]>()
// Connected DevTools panels, keyed by the tab they inspect.
const panelPorts = new Map<number, browser.Runtime.Port>()

// ── Receive mock logs from content scripts ──────────────────────────────────
browser.runtime.onMessage.addListener((message: unknown, sender) => {
  const msg = message as { type?: string; entry?: MockLogEntry } | null
  if (!msg || msg.type !== 'MOCK_LOG' || !msg.entry) return
  const tabId = sender.tab?.id
  if (tabId === undefined) return

  const buffer = buffers.get(tabId) ?? []
  buffer.push(msg.entry)
  if (buffer.length > BUFFER_CAP) buffer.splice(0, buffer.length - BUFFER_CAP)
  buffers.set(tabId, buffer)

  panelPorts.get(tabId)?.postMessage({ type: 'MOCK_LOG', entry: msg.entry })
})

// ── DevTools panel connections ──────────────────────────────────────────────
browser.runtime.onConnect.addListener((port) => {
  if (port.name !== 'wobb-devtools') return

  let tabId: number | undefined

  port.onMessage.addListener((message: unknown) => {
    const msg = message as { type?: string; tabId?: number } | null
    if (msg?.type === 'INIT' && typeof msg.tabId === 'number') {
      tabId = msg.tabId
      panelPorts.set(tabId, port)
      port.postMessage({ type: 'BACKLOG', entries: buffers.get(tabId) ?? [] })
    }
  })

  port.onDisconnect.addListener(() => {
    if (tabId !== undefined && panelPorts.get(tabId) === port) {
      panelPorts.delete(tabId)
    }
  })
})

// ── Clear a tab's buffer on navigation (mirrors DevTools "clear on navigate") ─
browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status !== 'loading') return
  buffers.delete(tabId)
  panelPorts.get(tabId)?.postMessage({ type: 'NAVIGATED' })
})
