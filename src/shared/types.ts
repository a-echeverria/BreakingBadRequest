export interface HeaderAction {
  name: string
  value?: string
  /** 'set' overrides an existing header or adds it if absent. 'remove' deletes it. */
  operation: 'set' | 'remove'
}

export interface MockConfig {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | '*'
  statusCode: number
  responseBody: string
  contentType: string
  delay?: number
  headers?: HeaderAction[]
}

export interface QueryParamOp {
  name: string
  value?: string
  /** 'set' overrides an existing param or adds it if absent. 'remove' deletes it. */
  operation: 'set' | 'remove'
}

export interface RequestConfig {
  /** HTTP method to force. 'KEEP' leaves the original method untouched. */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'KEEP'
  queryParams?: QueryParamOp[]
  /** Full-URL find/replace. Literal unless urlFindRegex is set. */
  urlFind?: string
  urlReplace?: string
  urlFindRegex?: boolean
  requestHeaders?: HeaderAction[]
  /** Full-replacement body. Applied only when replaceBody is true. */
  body?: string
  replaceBody?: boolean
  delay?: number
}

export interface Rule {
  id: string
  name: string
  urlPattern: string
  isActive: boolean
  type: 'mock' | 'request'
  createdAt: number
  updatedAt: number
  mock?: MockConfig
  request?: RequestConfig
  /** Optional group name. Rules sharing a group can be toggled together. Not used at interception time. */
  group?: string
}

export const StorageKeys = {
  RULES: 'rules',
  GLOBAL_ENABLED: 'globalEnabled',
  GROUPS: 'groups',
} as const

export type MessageType = 'GET_MOCK_RULES'

export interface Message {
  type: MessageType
}

/**
 * A single intercepted request, shown in the DevTools panel.
 * Covers both mock (synthetic response) and request (transformed & forwarded) events.
 */
export interface MockLogEntry {
  id: string
  timestamp: number
  method: string
  url: string
  ruleId: string
  ruleName: string
  /** 'mock' = synthetic response; 'request' = transformed real request. Defaults to 'mock'. */
  entryType?: 'mock' | 'request'
  /** Human-readable summary of what a request rule changed (request entries only). */
  modifications?: string[]
  // Mock-only fields (present for entryType === 'mock'):
  statusCode: number
  contentType: string
  responseBody: string
  /** Resolved response headers actually sent, including Content-Type (mock entries only). */
  headers?: { name: string; value: string }[]
  delay?: number
  source: 'fetch' | 'xhr'
}
