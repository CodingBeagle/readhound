import type { ReadhoundDB } from './schema'

/** A stored setting's value, or `fallback` when it has never been set. Keys live in domain/settings.ts. */
export async function getSetting<T>(db: ReadhoundDB, key: string, fallback: T): Promise<T> {
  return ((await db.settings.get(key))?.value as T | undefined) ?? fallback
}

/** Stores a setting's value, replacing any earlier one. */
export async function putSetting(db: ReadhoundDB, key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value })
}

/** Forgets a setting, so reads fall back to their default again. */
export async function deleteSetting(db: ReadhoundDB, key: string): Promise<void> {
  await db.settings.delete(key)
}
