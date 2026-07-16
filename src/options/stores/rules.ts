import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Rule } from '../../shared/types'
import {
  getRules,
  saveRules,
  getGroups,
  saveGroups,
  getGlobalEnabled,
  setGlobalEnabled,
} from '../../shared/storage'

export const useRulesStore = defineStore('rules', () => {
  const rules = ref<Rule[]>([])
  const groups = ref<string[]>([])
  const globalEnabled = ref(true)
  const loading = ref(false)

  async function loadRules(): Promise<void> {
    loading.value = true
    try {
      ;[rules.value, groups.value, globalEnabled.value] = await Promise.all([
        getRules(),
        getGroups(),
        getGlobalEnabled(),
      ])
    } finally {
      loading.value = false
    }
  }

  // Keep only the config block that matches the rule's type. The editor pre-fills
  // both (mock/request); persisting the irrelevant one bloats exports and is
  // confusing. `type` is the single source of truth at runtime.
  function sanitizeRule(rule: Rule): Rule {
    const clean = { ...rule }
    if (clean.type !== 'mock') delete clean.mock
    if (clean.type !== 'request') delete clean.request
    if (!clean.group?.trim()) delete clean.group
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

  async function deleteRules(ids: string[]): Promise<void> {
    const set = new Set(ids)
    rules.value = rules.value.filter((r) => !set.has(r.id))
    await saveRules(rules.value)
  }

  // Distinct, non-empty group names, sorted — union of persisted groups and any group still
  // referenced by a rule (e.g. imported rules). Used by the editor dropdown and the list.
  const groupNames = computed(() => {
    const referenced = rules.value.map((r) => r.group?.trim()).filter((g): g is string => !!g)
    return [...new Set([...groups.value, ...referenced])].sort((a, b) => a.localeCompare(b))
  })

  async function createGroup(name: string): Promise<void> {
    const clean = name.trim()
    if (!clean) throw new Error('Group name cannot be empty.')
    if (groups.value.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      throw new Error(`A group named "${clean}" already exists.`)
    }
    groups.value.push(clean)
    await saveGroups(groups.value)
  }

  async function deleteGroup(name: string): Promise<void> {
    groups.value = groups.value.filter((g) => g !== name)
    const now = Date.now()
    let rulesChanged = false
    for (const rule of rules.value) {
      if ((rule.group?.trim() ?? '') === name) {
        delete rule.group
        rule.updatedAt = now
        rulesChanged = true
      }
    }
    await saveGroups(groups.value)
    if (rulesChanged) await saveRules(rules.value)
  }

  async function setRuleGroup(id: string, group: string): Promise<void> {
    const rule = rules.value.find((r) => r.id === id)
    if (!rule) return
    const next = group.trim()
    if ((rule.group?.trim() ?? '') === next) return
    if (next) rule.group = next
    else delete rule.group
    rule.updatedAt = Date.now()
    await saveRules(rules.value)
  }

  async function setGroupActive(group: string, active: boolean): Promise<void> {
    const now = Date.now()
    let changed = false
    for (const rule of rules.value) {
      if ((rule.group?.trim() ?? '') === group && rule.isActive !== active) {
        rule.isActive = active
        rule.updatedAt = now
        changed = true
      }
    }
    if (changed) await saveRules(rules.value)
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

    // Register any groups carried by imported rules so they show up as first-class groups.
    const imports = prepared.map((r) => r.group?.trim()).filter((g): g is string => !!g)
    const additions = [...new Set(imports)].filter(
      (g) => !groups.value.some((existing) => existing.toLowerCase() === g.toLowerCase()),
    )
    if (additions.length) {
      groups.value.push(...additions)
      await saveGroups(groups.value)
    }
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
    groups,
    globalEnabled,
    loading,
    groupNames,
    loadRules,
    saveRule,
    deleteRule,
    deleteRules,
    toggleRule,
    createGroup,
    deleteGroup,
    setRuleGroup,
    setGroupActive,
    toggleGlobal,
    importRules,
    createEmptyRule,
  }
})
