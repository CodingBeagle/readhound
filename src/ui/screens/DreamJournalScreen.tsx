import { Moon } from 'lucide-react'

import { t } from '@/i18n'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { BackLink } from '@/ui/books/BackLink'
import { DreamBooks } from '@/ui/dreams/DreamBooks'
import { useDreams, useJournalNights, useLastDreamNight } from '@/ui/dreams/useDreams'
import { dayLabel } from '@/ui/format'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { useAsleep } from '@/ui/season/season'

const d = t.dreams

/**
 * Zico's dream journal (design doc, Dream journal): the nights he dreamt,
 * newest first, back to the first night after the first book was added.
 */
export function DreamJournalScreen() {
  const nights = useJournalNights()
  const dreams = useDreams(nights)
  const latest = useLastDreamNight()
  const asleep = useAsleep()
  return (
    <>
      <BackLink />
      <ScreenHeader title={d.title} />
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{d.intro}</p>
      {asleep && (
        <div className="animate-rise surface mb-5 flex items-center gap-3 p-3 pr-4" data-testid="dreaming-now">
          <BuddyArt mood="snoozing" className="size-16 shrink-0" />
          <p className="text-sm font-medium">{d.dreaming}</p>
        </div>
      )}
      <ol className="stagger tint-cycle flex flex-col gap-4" data-testid="dream-journal">
        {dreams?.map((dream) => (
          <li key={dream.night} className="surface p-4" data-testid="dream-entry">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              <Moon aria-hidden className="size-3.5 text-primary" />
              {dream.night === latest ? d.lastNight : d.night(dayLabel(dream.night, { weekday: 'short', day: 'numeric', month: 'short' }))}
            </h2>
            <p className="mt-2 font-medium italic">{dream.text}</p>
            <DreamBooks entryIds={dream.entryIds} />
          </li>
        ))}
      </ol>
      {dreams && dreams.length === 0 && (
        <p className="text-sm text-muted-foreground" data-testid="no-dreams">
          {d.noDreams}
        </p>
      )}
      {dreams && dreams.length > 0 && dreams.every((x) => x.entryIds.length === 0) && <p className="mt-4 text-sm text-muted-foreground">{d.emptyHint}</p>}
    </>
  )
}
