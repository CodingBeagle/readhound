import { BookOpenText, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { pageWindows } from '@/domain/stats'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { useStatsModel } from '@/ui/hooks/useStats'
import { CountUp } from '@/ui/motion/CountUp'
import { formatNumber } from '@/ui/format'

const p = t.screens.pagesRead

/** Home card with the pages read today, this week, this month and this year; each opens the Pages read screen on that period. */
export function PagesReadCard({ className }: { className?: string }) {
  const model = useStatsModel()
  const { clock } = useServices()
  if (!model) return null
  const windows = pageWindows(model, todayOf(clock))

  return (
    <section aria-label={p.homeLabel} data-testid="pages-read-card" className={cn('animate-rise flex flex-col gap-2 surface p-4', className)}>
      <Link to="/stats/pages" className="flex items-center justify-between gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <span className="flex items-center gap-1.5">
          <BookOpenText aria-hidden className="size-4" />
          {p.title}
        </span>
        <ChevronRight aria-hidden className="size-4" />
      </Link>
      <ul className="grid grid-cols-4 gap-1">
        {windows.map((w) => (
          <li key={w.key}>
            <Link
              to={`/stats/pages?period=${w.key}`}
              aria-label={p.tileLabel(p.windows[w.key], formatNumber(w.pages))}
              data-testid={`pages-read-${w.key}`}
              className="flex flex-col items-center rounded-lg px-1 py-1.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="stat-value text-xl font-bold tabular-nums">
                <CountUp value={formatNumber(w.pages)} />
              </span>
              <span className="text-xs text-muted-foreground">{p.short[w.key]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
