import { useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'

import { useServices } from '@/app/services'
import { putSetting } from '@/db/settings'
import { loadQuotes, parseQuoteSettings, savedQuotes, type QuoteData, type QuoteSettings, type SavedQuote } from '@/domain/quotes'
import { SETTING_BUDDY_QUOTES } from '@/domain/settings'
import { useSetting } from '@/ui/hooks/useSetting'
import { useStatsModel } from '@/ui/hooks/useStats'

/** The buddy's quote settings; undefined while loading. */
export function useQuoteSettings(): QuoteSettings | undefined {
  return useSetting(SETTING_BUDDY_QUOTES, parseQuoteSettings)
}

/** Saves the buddy's quote settings. */
export function useSaveQuoteSettings() {
  const { db } = useServices()
  return (settings: QuoteSettings) => putSetting(db, SETTING_BUDDY_QUOTES, settings)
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
