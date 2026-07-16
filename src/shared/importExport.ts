import type { Rule } from './types'

interface ExportEnvelope {
  rules?: Rule[]
}

export function serializeRule(rule: Rule): string {
  // Strip Vue/Pinia reactive proxies before serializing (see saveRules in storage.ts).
  const plain = JSON.parse(JSON.stringify(rule)) as Rule
  return JSON.stringify(plain, null, 2)
}

export function serializeRules(rules: Rule[]): string {
  // Envelope form ({ rules: [...] }) round-trips through parseImportFile.
  const plain = JSON.parse(JSON.stringify(rules)) as Rule[]
  return JSON.stringify({ rules: plain }, null, 2)
}

export function parseImportFile(text: string): Rule[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('File is not valid JSON.')
  }

  let rules: unknown
  if (Array.isArray(data)) {
    rules = data
  } else if (Array.isArray((data as ExportEnvelope)?.rules)) {
    rules = (data as ExportEnvelope).rules
  } else {
    // A single exported rule object.
    rules = [data]
  }

  ;(rules as unknown[]).forEach((rule, i) => validateRule(rule, i))
  return rules as Rule[]
}

function validateRule(rule: unknown, index: number): void {
  const label = `Rule at position ${index + 1}`
  if (typeof rule !== 'object' || rule === null) {
    throw new Error(`${label} is not a valid object.`)
  }
  const r = rule as Record<string, unknown>

  const requireString = (field: string) => {
    if (typeof r[field] !== 'string') {
      throw new Error(`${label} is missing required text field "${field}".`)
    }
  }
  requireString('id')
  requireString('name')
  requireString('urlPattern')

  if (r.type !== 'mock' && r.type !== 'request') {
    throw new Error(`${label} has an invalid type.`)
  }
  if (typeof r.isActive !== 'boolean') {
    throw new Error(`${label} is missing required boolean field "isActive".`)
  }
  if (typeof r.createdAt !== 'number' || typeof r.updatedAt !== 'number') {
    throw new Error(`${label} is missing timestamp fields.`)
  }
  if (r.type === 'mock' && (typeof r.mock !== 'object' || r.mock === null)) {
    throw new Error(`${label} is a mock rule but has no mock configuration.`)
  }
  if (r.type === 'request' && (typeof r.request !== 'object' || r.request === null)) {
    throw new Error(`${label} is a request rule but has no request configuration.`)
  }
}
