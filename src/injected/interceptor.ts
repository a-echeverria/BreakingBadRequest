// This script runs in the PAGE's main world — no extension APIs available.
// Must be built as an IIFE with zero imports.
;(function () {
  // ── Types (inlined — no imports allowed) ──────────────────────────────────
  interface MockConfig {
    method: string
    statusCode: number
    responseBody: string
    contentType: string
    delay?: number
    headers?: HeaderAction[]
  }
  interface HeaderAction {
    name: string
    value?: string
    operation: 'add' | 'remove' | 'set'
  }
  interface QueryParamOp {
    name: string
    value?: string
    operation: 'add' | 'set' | 'remove'
  }
  interface RequestConfig {
    method?: string
    queryParams?: QueryParamOp[]
    urlFind?: string
    urlReplace?: string
    urlFindRegex?: boolean
    requestHeaders?: HeaderAction[]
    body?: string
    replaceBody?: boolean
    delay?: number
  }
  interface MockRule {
    id: string
    name: string
    urlPattern: string
    isActive: boolean
    type?: 'mock' | 'header' | 'request'
    mock?: MockConfig
    request?: RequestConfig
  }

  // A rule may carry stale config blocks from other types; the rule's `type`
  // is the source of truth for what it actually does. Fall back to config
  // presence only for legacy rules saved without a `type`.
  function actsAsMock(rule: MockRule): boolean {
    if (rule.type) return rule.type === 'mock' && !!rule.mock
    return !!rule.mock
  }
  function actsAsRequest(rule: MockRule): boolean {
    if (rule.type) return rule.type === 'request' && !!rule.request
    return !rule.mock && !!rule.request
  }

  // ── Debug logging (flip to true for verbose page-console tracing) ─────────
  const DEBUG = false
  const debug = (...args: unknown[]): void => {
    if (DEBUG) console.log(...args)
  }

  // ── State ─────────────────────────────────────────────────────────────────
  let mockRules: MockRule[] = []
  let rulesReady = false
  let logCounter = 0

  // ── Report a mocked request to the content script (for the DevTools panel) ─
  function emitMockLog(
    rule: MockRule,
    method: string,
    url: string,
    source: 'fetch' | 'xhr',
    headers: { name: string; value: string }[]
  ): void {
    if (!rule.mock) return
    window.postMessage(
      {
        source: 'WOMM_INJECTED',
        type: 'MOCK_LOG',
        entry: {
          id: `${Date.now()}-${logCounter++}`,
          timestamp: Date.now(),
          method,
          url,
          ruleId: rule.id,
          ruleName: rule.name,
          statusCode: rule.mock.statusCode,
          contentType: rule.mock.contentType,
          responseBody: rule.mock.responseBody,
          delay: rule.mock.delay,
          headers,
          source,
        },
      },
      '*'
    )
  }

  // ── Report a transformed request to the content script (DevTools panel) ────
  function emitRequestLog(
    rule: MockRule,
    method: string,
    url: string,
    source: 'fetch' | 'xhr',
    modifications: string[]
  ): void {
    window.postMessage(
      {
        source: 'WOMM_INJECTED',
        type: 'MOCK_LOG',
        entry: {
          id: `${Date.now()}-${logCounter++}`,
          timestamp: Date.now(),
          method,
          url,
          ruleId: rule.id,
          ruleName: rule.name,
          entryType: 'request',
          modifications,
          statusCode: 0,
          contentType: '',
          responseBody: '',
          delay: rule.request?.delay,
          source,
        },
      },
      '*'
    )
  }

  // ── Receive rules from content script ─────────────────────────────────────
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return
    if (event.data?.source !== 'WOMM_CONTENT') return
    if (event.data?.type === 'SET_MOCK_RULES') {
      mockRules = (event.data.rules as MockRule[]) ?? []
      rulesReady = true
      debug("debug:: [interceptor] rules received", mockRules.length, mockRules)
    }
  })

  // Signal to content script that the interceptor is ready
  window.postMessage({ source: 'WOMM_INJECTED', type: 'READY' }, '*')
  debug("debug:: [interceptor] loaded, READY sent")

  // ── URL Matching ──────────────────────────────────────────────────────────
  function matchesPattern(url: string, pattern: string): boolean {
    try {
      const SPECIAL = ".+^${}()|[]"
      const bs = String.fromCharCode(92)
      let escaped = ""
      const hasWildcard = pattern.includes("*") || pattern.includes("?")
      for (const ch of pattern) {
        if (ch === "*") escaped += ".*"
        else if (ch === "?") escaped += "."
        else if (SPECIAL.includes(ch) || ch === bs) escaped += bs + ch
        else escaped += ch
      }
      if (hasWildcard) return new RegExp("^" + escaped + "$").test(url)
      return new RegExp(escaped).test(url)
    } catch {
      return false
    }
  }

  function findMatchingRule(url: string, method: string): MockRule | null {
    for (const rule of mockRules) {
      if (!rule.isActive) continue
      const isMock = actsAsMock(rule)
      const isRequest = actsAsRequest(rule)
      if (!isMock && !isRequest) continue
      debug("debug:: [interceptor] testing rule", rule.urlPattern, "vs", url)
      // Mock rules filter by method; request rules apply to the actual method
      // unless they force a specific one (KEEP/absent = any).
      if (isMock && rule.mock) {
        const methodOk =
          rule.mock.method === '*' ||
          rule.mock.method.toUpperCase() === method.toUpperCase()
        if (!methodOk) continue
      }
      if (matchesPattern(url, rule.urlPattern)) return rule
    }
    return null
  }

  function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  // ── Request transformation ────────────────────────────────────────────────
  interface TransformResult {
    url: string
    method: string
    headers: HeaderAction[] // header ops to apply (normalized)
    body: string | undefined
    replaceBody: boolean
    modifications: string[]
  }

  function applyRequestTransform(
    url: string,
    method: string,
    cfg: RequestConfig
  ): TransformResult {
    const mods: string[] = []
    let newUrl = url
    let newMethod = method

    // Method override
    if (cfg.method && cfg.method !== 'KEEP' && cfg.method.toUpperCase() !== method.toUpperCase()) {
      newMethod = cfg.method.toUpperCase()
      mods.push(`method ${method}→${newMethod}`)
    }

    // Query-param operations
    if (cfg.queryParams && cfg.queryParams.length) {
      try {
        const u = new URL(newUrl, window.location.href)
        for (const op of cfg.queryParams) {
          if (!op.name) continue
          if (op.operation === 'remove') {
            u.searchParams.delete(op.name)
            mods.push(`-query ${op.name}`)
          } else if (op.operation === 'set') {
            u.searchParams.set(op.name, op.value ?? '')
            mods.push(`query ${op.name}=${op.value ?? ''}`)
          } else {
            u.searchParams.append(op.name, op.value ?? '')
            mods.push(`+query ${op.name}=${op.value ?? ''}`)
          }
        }
        newUrl = u.href
      } catch {
        debug("debug:: [interceptor] query transform failed for", newUrl)
      }
    }

    // Full-URL find/replace
    if (cfg.urlFind) {
      try {
        if (cfg.urlFindRegex) {
          newUrl = newUrl.replace(new RegExp(cfg.urlFind, 'g'), cfg.urlReplace ?? '')
        } else {
          newUrl = newUrl.split(cfg.urlFind).join(cfg.urlReplace ?? '')
        }
        if (newUrl !== url) mods.push(`url replace "${cfg.urlFind}"`)
      } catch {
        debug("debug:: [interceptor] url find/replace failed")
      }
    }

    // Header operations (normalized; applied per transport)
    const headers = (cfg.requestHeaders ?? []).filter((h) => h.name)
    for (const h of headers) {
      if (h.operation === 'remove') mods.push(`-header ${h.name}`)
      else if (h.operation === 'add') mods.push(`+header ${h.name}`)
      else mods.push(`header ${h.name}`)
    }

    // Body replacement
    const replaceBody = !!cfg.replaceBody
    let body: string | undefined
    if (replaceBody) {
      body = cfg.body ?? ''
      mods.push('body replaced')
    }

    if (cfg.delay) mods.push(`delay ${cfg.delay}ms`)

    return { url: newUrl, method: newMethod, headers, body, replaceBody, modifications: mods }
  }

  // Apply header ops onto a Headers object (for fetch).
  function applyHeaderOps(headers: Headers, ops: HeaderAction[]): void {
    for (const op of ops) {
      if (op.operation === 'remove') headers.delete(op.name)
      else if (op.operation === 'add') headers.append(op.name, op.value ?? '')
      else headers.set(op.name, op.value ?? '')
    }
  }

  // Build an ordered response-header map for XHR (which has no native Headers
  // object to lean on). Keyed by lowercase name; preserves the op's original casing.
  function buildResponseHeaders(
    contentType: string,
    ops: HeaderAction[]
  ): Map<string, { name: string; value: string }> {
    const map = new Map<string, { name: string; value: string }>()
    map.set('content-type', { name: 'Content-Type', value: contentType })
    for (const op of ops) {
      const key = op.name.toLowerCase()
      if (op.operation === 'remove') {
        map.delete(key)
      } else if (op.operation === 'set') {
        map.set(key, { name: op.name, value: op.value ?? '' })
      } else {
        const existing = map.get(key)
        const value = existing ? `${existing.value}, ${op.value ?? ''}` : (op.value ?? '')
        map.set(key, { name: existing?.name ?? op.name, value })
      }
    }
    return map
  }

  function formatResponseHeaders(map: Map<string, { name: string; value: string }>): string {
    return Array.from(map.values())
      .map((h) => `${h.name}: ${h.value}`)
      .join('\r\n')
  }

  // ── fetch override ────────────────────────────────────────────────────────
  const originalFetch = window.fetch.bind(window)

  window.fetch = async function (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : (input as Request).url
    const method = (
      init?.method ??
      (typeof input !== 'string' && !(input instanceof URL)
        ? (input as Request).method
        : 'GET') ??
      'GET'
    ).toUpperCase()

    if (!rulesReady) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 300)
        const onMsg = (ev: MessageEvent) => {
          if (ev.data?.source === "WOMM_CONTENT" && ev.data?.type === "SET_MOCK_RULES") {
            clearTimeout(t)
            window.removeEventListener("message", onMsg)
            resolve()
          }
        }
        window.addEventListener("message", onMsg)
      })
    }
    const rule = findMatchingRule(url, method)
    debug("debug:: [interceptor] fetch", method, url, "rulesReady:", rulesReady, "rules:", mockRules.length, "match:", rule ? rule.urlPattern : null)
    if (rule && actsAsMock(rule) && rule.mock) {
      const { statusCode, responseBody, contentType, delay: d, headers: headerOps } = rule.mock
      if (d) await delay(d)
      debug("debug:: [interceptor] MOCKING fetch response", statusCode, responseBody.slice(0, 80))
      const responseHeaders = new Headers({ 'Content-Type': contentType })
      applyHeaderOps(responseHeaders, (headerOps ?? []).filter((h) => h.name))
      emitMockLog(rule, method, url, 'fetch', Array.from(responseHeaders.entries()).map(([name, value]) => ({ name, value })))
      return new Response(responseBody, {
        status: statusCode,
        headers: responseHeaders,
      })
    }

    if (rule && actsAsRequest(rule) && rule.request) {
      const cfg = rule.request
      const t = applyRequestTransform(url, method, cfg)

      // Merge incoming headers (from init or a Request input) then apply ops.
      const headers = new Headers(
        init?.headers ??
          (typeof input !== 'string' && !(input instanceof URL)
            ? (input as Request).headers
            : undefined)
      )
      applyHeaderOps(headers, t.headers)

      // Preserve the original body unless the rule replaces it. When input is a
      // Request object with a body, buffer it so we can re-issue with new url/method.
      let body: BodyInit | null | undefined = init?.body
      if (t.replaceBody) {
        body = t.body ?? ''
      } else if (
        body === undefined &&
        typeof input !== 'string' &&
        !(input instanceof URL) &&
        (input as Request).body
      ) {
        body = await (input as Request).clone().text()
      }

      const newInit: RequestInit = {
        ...init,
        method: t.method,
        headers,
        body,
      }

      if (cfg.delay) await delay(cfg.delay)
      debug("debug:: [interceptor] TRANSFORMING fetch request", t.method, t.url, t.modifications)
      emitRequestLog(rule, t.method, t.url, 'fetch', t.modifications)
      return originalFetch(t.url, newInit)
    }

    return originalFetch(input, init)
  }

  // ── XMLHttpRequest override ───────────────────────────────────────────────
  const OriginalXHR = window.XMLHttpRequest

  class InterceptedXHR extends OriginalXHR {
    private _mockRule: MockRule | null = null
    private _method = 'GET'
    private _url = ''
    private _transform: TransformResult | null = null

    open(
      method: string,
      url: string | URL,
      async?: boolean,
      user?: string | null,
      password?: string | null
    ): void {
      this._method = method.toUpperCase()
      this._url = url.toString()
      this._mockRule = findMatchingRule(this._url, this._method)

      // For a request rule, compute the URL/method rewrite up front and open
      // against the rewritten target so the real request goes to the new URL.
      let openMethod = method
      let openUrl: string | URL = url
      if (this._mockRule && actsAsRequest(this._mockRule) && this._mockRule.request) {
        this._transform = applyRequestTransform(this._url, this._method, this._mockRule.request)
        openMethod = this._transform.method
        openUrl = this._transform.url
      }

      // Always open the real request so setRequestHeader/withCredentials/responseType
      // stay valid. When mocking we skip super.send(), so no network request is issued.
      if (async === undefined) {
        super.open(openMethod, openUrl as string)
      } else {
        super.open(openMethod, openUrl as string, async, user ?? undefined, password ?? undefined)
      }
    }

    setRequestHeader(name: string, value: string): void {
      // For request rules, suppress the app's own value on headers we set or
      // remove, so our ops (applied in send) fully override rather than combine.
      const cfg = this._mockRule?.request
      if (cfg && this._mockRule && actsAsRequest(this._mockRule)) {
        const lname = name.toLowerCase()
        const overridden = (cfg.requestHeaders ?? []).some(
          (o) =>
            o.name.toLowerCase() === lname &&
            (o.operation === 'remove' || o.operation === 'set')
        )
        if (overridden) return
      }
      super.setRequestHeader(name, value)
    }

    send(body?: Document | XMLHttpRequestBodyInit | null): void {
      const rule = this._mockRule

      if (rule && actsAsRequest(rule) && this._transform) {
        const t = this._transform
        // Apply header ops now (after open, before send). 'remove' ops are handled
        // by suppression in setRequestHeader, so only 'set'/'add' emit a value.
        for (const h of t.headers) {
          if (h.operation === 'remove') continue
          super.setRequestHeader(h.name, h.value ?? '')
        }
        const outBody = t.replaceBody ? (t.body ?? '') : body
        emitRequestLog(rule, t.method, t.url, 'xhr', t.modifications)
        const d = rule.request.delay
        if (d) {
          setTimeout(() => super.send(outBody as XMLHttpRequestBodyInit | null), d)
        } else {
          super.send(outBody as XMLHttpRequestBodyInit | null)
        }
        return
      }

      if (rule && actsAsMock(rule) && rule.mock) {
        const { statusCode, responseBody, contentType, delay: d, headers: headerOps } = rule.mock
        const headerMap = buildResponseHeaders(contentType, (headerOps ?? []).filter((h) => h.name))
        emitMockLog(rule, this._method, this._url, 'xhr', Array.from(headerMap.values()))
        const doRespond = () => {
          // Fire readyState transitions: OPENED(1) -> HEADERS_RECEIVED(2) -> LOADING(3) -> DONE(4)
          const transitions: [number, string][] = [
            [1, 'readystatechange'],
            [2, 'readystatechange'],
            [3, 'readystatechange'],
            [4, 'readystatechange'],
          ]
          let i = 0
          const next = () => {
            if (i >= transitions.length) {
              this.dispatchEvent(new ProgressEvent('load'))
              this.dispatchEvent(new ProgressEvent('loadend'))
              return
            }
            const [state, eventName] = transitions[i++]
            Object.defineProperty(this, 'readyState', {
              get: () => state,
              configurable: true,
            })
            if (state === 4) {
              Object.defineProperty(this, 'status', { get: () => statusCode, configurable: true })
              Object.defineProperty(this, 'statusText', { get: () => 'OK', configurable: true })
              Object.defineProperty(this, 'responseText', { get: () => responseBody, configurable: true })
              Object.defineProperty(this, 'response', { get: () => responseBody, configurable: true })
              Object.defineProperty(this, 'responseURL', { get: () => this._url, configurable: true })
              const headerString = formatResponseHeaders(headerMap)
              Object.defineProperty(this, 'getAllResponseHeaders', {
                value: () => headerString,
                configurable: true,
              })
              Object.defineProperty(this, 'getResponseHeader', {
                value: (name: string) => headerMap.get(name.toLowerCase())?.value ?? null,
                configurable: true,
              })
            }
            this.dispatchEvent(new Event(eventName))
            next()
          }
          next()
        }

        if (d) {
          setTimeout(doRespond, d)
        } else {
          // Use setTimeout(0) to keep async behaviour consistent with real XHR
          setTimeout(doRespond, 0)
        }
        return
      }
      super.send(body)
    }
  }

  window.XMLHttpRequest = InterceptedXHR as typeof XMLHttpRequest
})()
