import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo } from 'react'

import { useServices } from '@/app/services'
import { getSetting, putSetting } from '@/db/settings'
import { postcardPalette, postcards, type Postcard, type PostcardPalette } from '@/domain/postcards'
import { SETTING_POSTCARDS_OPENED } from '@/domain/settings'
import { useSetting } from '@/ui/hooks/useSetting'
import { useStatsModel } from '@/ui/hooks/useStats'
import { useSpineColour } from '@/ui/books/useSpineColour'

/** Every postcard, newest first; undefined while loading. */
export function usePostcards(): Postcard[] | undefined {
  const model = useStatsModel()
  const { db } = useServices()
  const notes = useLiveQuery(() => db.notes.toArray(), [db])
  return useMemo(() => (model && notes ? postcards(model, notes) : undefined), [model, notes])
}

/** The read ids of postcards already opened; undefined while loading. */
export function useOpenedPostcards(): ReadonlySet<string> | undefined {
  return useSetting(SETTING_POSTCARDS_OPENED, (v) => new Set(Array.isArray(v) ? (v as string[]) : []))
}

/** Marks a postcard as opened, so it is no longer announced as new. */
export function useMarkPostcardOpened(): (id: string) => Promise<void> {
  const { db } = useServices()
  return useCallback(
    async (id: string) => {
      const opened = await getSetting<string[]>(db, SETTING_POSTCARDS_OPENED, [])
      if (!opened.includes(id)) await putSetting(db, SETTING_POSTCARDS_OPENED, [...opened, id])
    },
    [db],
  )
}

/** The card's colours: its scene's, tinted by the cover's colour once read (a cloth colour until then). */
export function usePostcardPalette(card: Pick<Postcard, 'coverUrl' | 'entryId' | 'scene'>): PostcardPalette {
  const cover = useSpineColour(card.coverUrl, card.entryId)
  return useMemo(() => postcardPalette(card.scene, cover), [card.scene, cover])
}
