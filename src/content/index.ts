import browser from 'webextension-polyfill'
import { getRules, getGlobalEnabled } from '../shared/storage'

// Flip to true for verbose page-console tracing.
const DEBUG = false
const debug = (...args: unknown[]): void => {
  if (DEBUG) console.log(...args)
}

async function pushRulesToPage(): Promise<void> {
  debug('debug:: [content] pushRulesToPage called')
  try {
    const [rules, globalEnabled] = await Promise.all([getRules(), getGlobalEnabled()])
    const activeRules = globalEnabled
      ? rules.filter((r) => (r.type === 'mock' || r.type === 'request') && r.isActive)
      : []
    debug('debug:: [content] pushing rules to page', activeRules.length, activeRules)
    window.postMessage(
      { source: 'WOMM_CONTENT', type: 'SET_MOCK_RULES', rules: activeRules },
      '*'
    )
  } catch (e) {
    debug('debug:: [content] ERROR:', e)
  }
}

// Relay messages coming from the injected interceptor (main world).
window.addEventListener('message', (event) => {
  if (event.source !== window) return
  if (event.data?.source !== 'WOMM_INJECTED') return

  // When the injected interceptor signals it is ready, push current rules.
  if (event.data.type === 'READY') {
    debug('debug:: [content] interceptor READY signal received')
    pushRulesToPage()
    return
  }

  // Forward mocked-request logs to the background router (for the DevTools panel).
  if (event.data.type === 'MOCK_LOG' && event.data.entry) {
    browser.runtime
      .sendMessage({ type: 'MOCK_LOG', entry: event.data.entry })
      .catch(() => {
        // No receiver (background asleep / not ready) — safe to ignore.
      })
  }
})

// Re-push whenever rules change in storage
browser.storage.onChanged.addListener(() => {
  pushRulesToPage()
})
