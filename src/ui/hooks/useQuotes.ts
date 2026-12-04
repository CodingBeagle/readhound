import { useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'

import { useServices } from '@/app/services'
import { loadQuotes, parseQuoteSettings, savedQuotes, SETTING_BUDDY_QUOTES, type QuoteData, type QuoteSettings, type SavedQuote } from '@/domain/quotes'
import { useStatsModel } from '@/ui/hooks/useStats'

/** The buddy's quote settings; undefined while loading. */
export function useQuoteSettings(): QuoteSettings | undefined {
  const { db } = useServices()
  return useLiveQuery(async () => parseQuoteSettings((await db.settings.get(SETTING_BUDDY_QUOTES))?.value), [db])
}

/** Saves the buddy's quote settings. */
export function useSaveQuoteSettings() {
  const { db } = useServices()
  return (settings: QuoteSettings) => db.settings.put({ key: SETTING_BUDDY_QUOTES, value: settings })
}

/** The bundled quote book, loaded on first use; undefined until it is loaded or while `enabled` is false. */
export function useQuoteData(enabled: boolean): QuoteData | undefined {
  return useQuery({ queryKey: ['quotes'], queryFn: loadQuotes, enabled, staleTime: Infinity, gcTime: Infinity }).data
}

/** The reader's own saved quotes on books in the library, newest first; empty while `enabled` is false, undefined while loading. */
export function useSavedQuotes(enabled: boolean): SavedQuote[] | undefined {
  const { db } = useServices()
  const model = useStatsModel()
  const notes = useLiveQuery(async () => (enabled ? (await db.notes.toArray()).filter((n) => n.kind === 'quote') : []), [db, enabled])
  return useMemo(() => {
    if (!enabled) return []
    return notes && model ? savedQuotes(notes, model.books) : undefined
  }, [enabled, notes, model])
}
