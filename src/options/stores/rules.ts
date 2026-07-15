import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Rule } from '../../shared/types'
import { getRules, saveRules, getGlobalEnabled, setGlobalEnabled } from '../../shared/storage'

export const useRulesStore = defineStore('rules', () => {
  const rules = ref<Rule[]>([])
  const globalEnabled = ref(true)
  const loading = ref(false)

  async function loadRules(): Promise<void> {
    loading.value = true
    try {
      ;[rules.value, globalEnabled.value] = await Promise.all([
        getRules(),
        getGlobalEnabled(),
      ])
    } finally {
      loading.value = false
    }
  }

  // Keep only the config block that matches the rule's type. The editor pre-fills
  // all three (mock/header/request); persisting the irrelevant ones bloats exports
  // and is confusing. `type` is the single source of truth at runtime.
  function sanitizeRule(rule: Rule): Rule {
    const clean = { ...rule }
    if (clean.type !== 'mock') delete clean.mock
    if (clean.type !== 'header') delete clean.headerModifications
    if (clean.type !== 'request') delete clean.request
    return clean
  }

  async function saveRule(rule: Rule): Promise<void> {
    const clean = sanitizeRule(rule)
    const index = rules.value.findIndex((r) => r.id === clean.id)
    if (index >= 0) {
      rules.value[index] = clean
    } else {
      rules.value.push(clean)
    }
    await saveRules(rules.value)
  }

  async function deleteRule(id: string): Promise<void> {
    rules.value = rules.value.filter((r) => r.id !== id)
    await saveRules(rules.value)
  }

  async function toggleRule(id: string): Promise<void> {
    const rule = rules.value.find((r) => r.id === id)
    if (!rule) return
    rule.isActive = !rule.isActive
    rule.updatedAt = Date.now()
    await saveRules(rules.value)
  }

  async function toggleGlobal(): Promise<void> {
    globalEnabled.value = !globalEnabled.value
    await setGlobalEnabled(globalEnabled.value)
  }

  async function importRules(imported: Rule[]): Promise<void> {
    const existingNames = new Set(rules.value.map((r) => r.name))
    const batchNames = new Set<string>()
    for (const rule of imported) {
      if (existingNames.has(rule.name)) {
        throw new Error(`A rule named "${rule.name}" already exists.`)
      }
      if (batchNames.has(rule.name)) {
        throw new Error(`The file contains duplicate rules named "${rule.name}".`)
      }
      batchNames.add(rule.name)
    }

    const now = Date.now()
    const prepared = imported.map((rule, i) => ({
      ...rule,
      id: (now + i).toString(),
      createdAt: now,
      updatedAt: now,
    }))

    rules.value.push(...prepared)
    await saveRules(rules.value)
  }

  function createEmptyRule(): Rule {
    const now = Date.now()
    return {
      id: now.toString(),
      name: '',
      urlPattern: '',
      isActive: true,
      type: 'mock',
      createdAt: now,
      updatedAt: now,
      mock: {
        method: 'GET',
        statusCode: 200,
        responseBody: '{}',
        contentType: 'application/json',
        headers: [],
      },
    }
  }

  return {
    rules,
    globalEnabled,
    loading,
    loadRules,
    saveRule,
    deleteRule,
    toggleRule,
    toggleGlobal,
    importRules,
    createEmptyRule,
  }
})
