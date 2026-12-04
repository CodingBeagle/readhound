import { Gift } from 'lucide-react'
import { Link } from 'react-router'

import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'

const w = t.wrapped

/** The December invitation on Home to watch this year's Zico's Wrapped. */
export function WrappedCard({ year, className }: { year: number; className?: string }) {
  return (
    <Link
      to={`/stats/year/${year}`}
      data-testid="wrapped-card"
      className={cn(
        'wrapped-card animate-rise group relative flex items-center gap-3 overflow-hidden rounded-[var(--radius)] border border-border p-3 pr-4 shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      <BuddyArt mood="excited" head className="size-20 shrink-0 transition-transform group-hover:-rotate-6" />
      <div className="relative min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          <Gift aria-hidden className="size-3.5 text-primary" />
          {w.name}
        </p>
        <p className="title text-lg leading-tight font-bold">{w.homeTitle(year)}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{w.homeBody}</p>
        <p className="mt-1.5 text-sm font-semibold text-primary">{w.homeAction} →</p>
      </div>
    </Link>
  )
}
