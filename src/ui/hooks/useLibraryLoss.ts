import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'

import { useDemo, useServices } from '@/app/services'
import { readBookCount, subscribeBookCount, writeBookCount } from '@/lib/libraryMarker'

/**
 * Notices a library that vanished between visits (design doc, Storage). The
 * book count is noted on the device while the library has books; if the app
 * then opens to an empty database, `lostBooks` is that earlier count.
 * Emptying the library during a visit (removing the last book, the danger
 * zone) clears the note instead. Never in demo mode.
 */
export function useLibraryLoss(): { lostBooks: number; startFresh: () => void } {
  const { db } = useServices()
  const demo = useDemo()
  const count = useLiveQuery(() => db.entries.count(), [db])
  const noted = useSyncExternalStore(
    subscribeBookCount,
    () => readBookCount(db.name),
    () => 0,
  )
  const seen = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (demo.active || count === undefined) return
    if (count > 0 || (seen.current ?? 0) > 0) writeBookCount(db.name, count)
    seen.current = count
  }, [db, demo.active, count])

  const startFresh = useCallback(() => writeBookCount(db.name, 0), [db])
  return { lostBooks: !demo.active && count === 0 ? noted : 0, startFresh }
}
