/**
 * The reader's own Google Books API key: a per-device preference in
 * localStorage, never in backups (Profile > Books > Book sources). Without
 * one, only Open Library is asked.
 */

export const GOOGLE_BOOKS_KEY = 'readhound.googleBooksKey'

const listeners = new Set<() => void>()
/** Fallback when localStorage is blocked, so the key still works for this visit. */
let memory: string | undefined

export function googleBooksKey(): string | undefined {
  try {
    return localStorage.getItem(GOOGLE_BOOKS_KEY) ?? undefined
  } catch {
    return memory
  }
}

/** Saves a trimmed key; an empty one removes it. */
export function saveGoogleBooksKey(key: string): void {
  const value = key.trim()
  try {
    if (value) localStorage.setItem(GOOGLE_BOOKS_KEY, value)
    else localStorage.removeItem(GOOGLE_BOOKS_KEY)
  } catch {
    // Blocked storage: the key holds until the page reloads.
    memory = value || undefined
  }
  listeners.forEach((l) => l())
}

export function subscribeGoogleBooksKey(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
