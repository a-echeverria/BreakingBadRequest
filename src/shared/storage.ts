import browser from 'webextension-polyfill'
import type { Rule } from './types'
import { StorageKeys } from './types'

export async function getRules(): Promise<Rule[]> {
  const result = await browser.storage.local.get(StorageKeys.RULES)
  return (result[StorageKeys.RULES] as Rule[]) ?? []
}

export async function saveRules(rules: Rule[]): Promise<void> {
  // Strip Vue/Pinia reactive proxies — Firefox's structured clone rejects them (DataCloneError).
  const plain = JSON.parse(JSON.stringify(rules)) as Rule[]
  await browser.storage.local.set({ [StorageKeys.RULES]: plain })
}

export async function getGroups(): Promise<string[]> {
  const result = await browser.storage.local.get(StorageKeys.GROUPS)
  return (result[StorageKeys.GROUPS] as string[]) ?? []
}

export async function saveGroups(groups: string[]): Promise<void> {
  // Strip Vue/Pinia reactive proxies — Firefox's structured clone rejects them (DataCloneError).
  const plain = JSON.parse(JSON.stringify(groups)) as string[]
  await browser.storage.local.set({ [StorageKeys.GROUPS]: plain })
}

export async function getGlobalEnabled(): Promise<boolean> {
  const result = await browser.storage.local.get(StorageKeys.GLOBAL_ENABLED)
  const value = result[StorageKeys.GLOBAL_ENABLED]
  return value === undefined ? true : (value as boolean)
}

export async function setGlobalEnabled(enabled: boolean): Promise<void> {
  await browser.storage.local.set({ [StorageKeys.GLOBAL_ENABLED]: enabled })
}
