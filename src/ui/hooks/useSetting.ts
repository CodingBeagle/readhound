import { useLiveQuery } from 'dexie-react-hooks'

import { useServices } from '@/app/services'
import { DEFAULT_PREFERRED_LANGUAGES } from '@/domain/editions'
import { SETTING_PREFERRED_LANGUAGES } from '@/domain/settings'

/**
 * A stored setting, kept live: `parse` turns the raw stored value (undefined
 * when never set) into what the caller wants. Undefined while loading.
 */
export function useSetting<T>(key: string, parse: (value: unknown) => T): T | undefined {
  const { db } = useServices()
  // parse is left out of the deps on purpose: callers pass inline functions.
  return useLiveQuery(async () => parse((await db.settings.get(key))?.value), [db, key])
}

/** The reader's preferred edition languages, best first; undefined while loading. */
export function usePreferredLanguages(): string[] | undefined {
  return useSetting(SETTING_PREFERRED_LANGUAGES, (v) => (v as string[] | undefined) ?? DEFAULT_PREFERRED_LANGUAGES)
}
