import { Moon, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { putSetting } from '@/db/settings'
import { dreamsOn, isDreamMorning } from '@/domain/dreams'
import { SETTING_DREAM_CLOSED } from '@/domain/settings'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { useSetting } from '@/ui/hooks/useSetting'
import { useAsleep, useDemoDream } from '@/ui/season/season'

import { DreamBooks } from './DreamBooks'
import { useDreams, useLastDreamNight } from './useDreams'

const d = t.dreams

/**
 * Zico tells last night's dream on Home in the morning (06:00 to noon), on the
 * mornings after a night he dreamt, until the reader closes the card. The
 * demo's "Morning dream" switch shows one at any time.
 */
export function DreamCard({ className }: { className?: string }) {
  const { db, clock } = useServices()
  const asleep = useAsleep()
  const forced = useDemoDream()
  const night = useLastDreamNight()
  const closed = useSetting(SETTING_DREAM_CLOSED, (v) => (typeof v === 'string' ? v : null))
  // Zico only dreams on some nights; the demo switch always gives him one.
  const show = !asleep && (forced || (dreamsOn(night) && isDreamMorning(clock.now(), clock.timeZone()))) && closed !== undefined && closed !== night
  const dream = useDreams(show ? [night] : undefined)?.[0]
  if (!show || !dream) return null
  return (
    <section aria-labelledby="dream-card-title" data-testid="dream-card" className={cn('dream-card animate-rise relative surface p-4', className)}>
      <button
        type="button"
        onClick={() => void putSetting(db, SETTING_DREAM_CLOSED, night)}
        aria-label={d.card.close}
        title={d.card.close}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <X aria-hidden className="size-4" />
      </button>
      <div className="flex items-center gap-3 pr-8">
        <div className="relative shrink-0">
          <BuddyArt mood="sleepy" head className="size-16" />
          <Sparkles aria-hidden className="dream-twinkle absolute -top-1 -right-1 size-4 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            <Moon aria-hidden className="size-3.5 text-primary" />
            {d.card.eyebrow}
          </p>
          <h2 id="dream-card-title" className="title text-lg leading-tight font-bold">
            {d.card.title}
          </h2>
        </div>
      </div>
      <p className="mt-3 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-sm font-medium italic shadow-sm" data-testid="dream-text">
        {dream.text}
      </p>
      <DreamBooks entryIds={dream.entryIds} />
      <Link to="/dreams" className="mt-3 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">
        {d.card.journal} →
      </Link>
    </section>
  )
}
