import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { dreamFor, journalNights, lastDreamNight, type Dream } from '@/domain/dreams'
import { seriesByWork } from '@/domain/series'
import { t } from '@/i18n'
import { useStatsModel } from '@/ui/hooks/useStats'
import { useAsleep, useDemoDream } from '@/ui/season/season'

/** The morning of Zico's latest finished dream: today once he is up, yesterday while he still sleeps. */
export function useLastDreamNight(): string {
  const { clock } = useServices()
  return lastDreamNight(todayOf(clock), useAsleep())
}

/**
 * Zico's dreams for the given nights (design doc, Dream journal), worked out
 * from the library as it stood each night; undefined while loading.
 */
export function useDreams(nights: readonly string[] | undefined): Dream[] | undefined {
  const { db } = useServices()
  const model = useStatsModel()
  const notes = useLiveQuery(async () => (await db.notes.toArray()).filter((n) => n.kind === 'quote'), [db])
  const seriesOfWork = useLiveQuery(async () => seriesByWork(await db.series.toArray(), await db.seriesMembers.toArray()), [db])
  return useMemo(
    () => (nights && model && notes && seriesOfWork ? nights.map((night) => dreamFor({ model, night, notes, seriesOfWork }, t.dreams.words)) : undefined),
    [nights, model, notes, seriesOfWork],
  )
}

/** The nights Zico dreamt that the journal shows, newest first; undefined while loading. */
export function useJournalNights(): string[] | undefined {
  const latest = useLastDreamNight()
  const model = useStatsModel()
  // The demo's "Morning dream" switch always gives last night a dream, so the journal shows it too.
  const forced = useDemoDream()
  return useMemo(() => {
    if (!model || forced === undefined) return undefined
    const added = model.books.map((b) => b.entry.addedAt.slice(0, 10)).sort()[0]
    return journalNights(latest, added, { always: forced ? latest : undefined })
  }, [latest, model, forced])
}
