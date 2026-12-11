/**
 * How many books this device last saw in a library database, kept in
 * localStorage (design doc, Storage: noticing a lost library). The browser can
 * clear IndexedDB without telling the app; when it does and this note
 * survives, the app can say the library went missing instead of looking new.
 */
const PREFIX = 'readhound.bookCount.'
const listeners = new Set<() => void>()

export function readBookCount(dbName: string): number {
  try {
    const n = Number(localStorage.getItem(PREFIX + dbName))
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

export function writeBookCount(dbName: string, count: number) {
  try {
    if (count > 0) localStorage.setItem(PREFIX + dbName, String(count))
    else localStorage.removeItem(PREFIX + dbName)
  } catch {
    // Without storage there is nothing to compare against later.
  }
  for (const listener of listeners) listener()
}

export function subscribeBookCount(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
