import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { PAGE_WINDOWS, pageWindows, pagesByBook, pagesOverRange, type PageWindow, type PageWindowKey, type StatsModel } from '@/domain/stats'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BackLink } from '@/ui/books/BackLink'
import { BookCover } from '@/ui/books/BookCover'
import { useStatsModel } from '@/ui/hooks/useStats'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { CountUp } from '@/ui/motion/CountUp'
import { ChartCard } from '@/ui/stats/ChartCard'
import { SimpleBarChart } from '@/ui/stats/charts'
import { dayLabel, formatNumber, monthLabel } from '@/ui/format'

const p = t.screens.pagesRead

const isWindow = (value: string | null): value is PageWindowKey => PAGE_WINDOWS.includes(value as PageWindowKey)

/**
 * Pages read today, this week, this month and this year across all books
 * (design doc, Pages read). Tap a period to see its days or months and the
 * books the pages came from; the period is kept in `?period=`.
 */
export function PagesReadScreen() {
  const model = useStatsModel()
  const { clock } = useServices()
  const today = todayOf(clock)
  const [params, setParams] = useSearchParams()
  const selected: PageWindowKey = isWindow(params.get('period')) ? (params.get('period') as PageWindowKey) : 'today'
  const windows = useMemo(() => (model ? pageWindows(model, today) : undefined), [model, today])

  if (!model || !windows) return null
  const current = windows.find((w) => w.key === selected)!

  return (
    <>
      <BackLink />
      <ScreenHeader title={p.title} />
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{p.intro}</p>
      <div role="group" aria-label={p.title} className="stagger tint-cycle mb-5 grid grid-cols-2 gap-3">
        {windows.map((w) => (
          <WindowTile key={w.key} window={w} selected={w.key === selected} onSelect={() => setParams({ period: w.key }, { replace: true })} />
        ))}
      </div>
      <Breakdown model={model} window={current} />
      <p className="mt-5 text-xs text-muted-foreground">{p.note}</p>
    </>
  )
}

function WindowTile({ window: w, selected, onSelect }: { window: PageWindow; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-testid={`pages-window-${w.key}`}
      onClick={onSelect}
      className={cn(
        'flex min-w-0 flex-col surface p-4 text-left transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
      )}
    >
      <span className="text-xs font-medium text-muted-foreground">{p.windows[w.key]}</span>
      <span className="stat-value text-2xl font-bold tracking-tight tabular-nums">
        <CountUp value={formatNumber(w.pages)} />
      </span>
      <span className="text-xs text-muted-foreground">{p.compare(p.previous[w.key], formatNumber(w.previous.pages))}</span>
    </button>
  )
}

/** The selected period's days (or months) and the books behind its pages. */
function Breakdown({ model, window: w }: { model: StatsModel; window: PageWindow }) {
  const byMonth = w.key === 'year'
  // No chart for a single day, nor for a period with nothing to draw.
  const points = useMemo(() => (w.key === 'today' || w.pages === 0 ? [] : pagesOverRange(model, w, byMonth)), [model, w, byMonth])
  const books = useMemo(() => pagesByBook(model, w), [model, w])

  const tick = (key: string) => (byMonth ? monthLabel(key) : w.key === 'week' ? dayLabel(key, { weekday: 'short' }) : String(Number(key.slice(8))))
  const label = (key: string) => (byMonth ? monthLabel(key, { month: 'long', year: 'numeric' }) : dayLabel(key, { weekday: 'long', day: 'numeric', month: 'long' }))

  return (
    <div className="flex flex-col gap-4" data-testid="pages-breakdown" data-period={w.key}>
      {points.length > 0 && (
        <ChartCard
          title={byMonth ? p.perMonth : p.perDay}
          table={{ headers: [byMonth ? p.month : p.day, p.pages], rows: points.map((d) => [label(d.key), d.pages]) }}
        >
          <SimpleBarChart key={w.key} data={points} x="key" y="pages" name={p.pages} tickFormatter={tick} labelFormatter={label} />
        </ChartCard>
      )}
      <section aria-labelledby="pages-books" className="flex flex-col gap-3 surface p-4">
        <h2 id="pages-books" className="card-title text-sm font-semibold">
          {p.books}
        </h2>
        {books.length === 0 ? (
          <p className="text-sm text-muted-foreground">{p.none[w.key]}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {books.map(({ book, pages }) => (
              <li key={book.entry.id}>
                <Link to={`/book/${book.entry.id}`} className="flex items-center gap-3">
                  <BookCover url={book.edition.coverUrl} title={book.title} className="w-10 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{book.title}</span>
                    <span className="truncate text-xs text-muted-foreground">{book.authors.map((a) => a.name).join(', ') || t.common.unknownAuthor}</span>
                    <span className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="fill-bar block h-full rounded-full" style={{ width: `${(pages / books[0]!.pages) * 100}%` }} />
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{p.bookPages(formatNumber(pages))}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
