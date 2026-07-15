export function matchesPattern(url: string, pattern: string): boolean {
  try {
    // Wildcard: escape regex special chars except * and ?
    const escaped = pattern
      .replace(/[.+^${}()|[\]\]/g, '\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')
    return new RegExp(`^${escaped}$`).test(url)
  } catch {
    return false
  }
}
