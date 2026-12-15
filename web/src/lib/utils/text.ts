/** 'mapping_required' → 'Mapping required'. */
export function sentence(value: string): string {
  const text = value.replace(/[._-]+/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** '1 user', '3 users'. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`
}
