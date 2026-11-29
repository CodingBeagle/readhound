import { Link } from 'react-router'

import { progress, type BookView } from '@/domain/bookView'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BookCover } from '@/ui/books/BookCover'
import { LogPageForm } from '@/ui/books/LogPageForm'
import { ProgressBar } from '@/ui/books/ProgressBar'

/**
 * A book being read: cover, page, progress, finish forecast and the
 * "I'm on page" log. Used by Home's Currently reading list and, more compact,
 * inside the weekly goal card, where logging the page fills the week.
 */
export function ReadingBookItem({ book, forecast, compact = false }: { book: BookView; forecast?: { date: string }; compact?: boolean }) {
  const p = progress(book)
  const pageLabel = t.common.pageOf(book.currentPage, book.edition.pageCount)
  return (
    <>
      <Link to={`/book/${book.entry.id}`} className={cn('flex gap-3', compact ? 'mb-2' : 'mb-3')}>
        <BookCover url={book.edition.coverUrl} title={book.edition.title} className={compact ? 'w-10' : 'w-16'} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cn('font-semibold', compact && 'truncate text-sm')}>{book.edition.title}</span>
          <span className={cn('text-sm text-muted-foreground', compact && 'truncate text-xs')}>{book.authorNames.join(', ')}</span>
          {compact && p !== undefined ? (
            <ProgressBar value={p} label={pageLabel} />
          ) : (
            <span className="text-sm">{pageLabel}</span>
          )}
          {compact && (
            <span className="flex justify-between gap-2 text-xs text-muted-foreground">
              <span>{pageLabel}</span>
              <ForecastLine forecast={forecast} />
            </span>
          )}
        </div>
      </Link>
      {!compact && p !== undefined && (
        <div className="mb-3 flex flex-col gap-1">
          <ProgressBar value={p} label={pageLabel} />
          <ForecastLine forecast={forecast} />
        </div>
      )}
      <LogPageForm book={book} />
    </>
  )
}

function ForecastLine({ forecast }: { forecast?: { date: string } }) {
  if (!forecast) return null
  const label = new Date(`${forecast.date}T12:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short' })
  return <span className="text-xs text-muted-foreground">{t.screens.stats.finishAround(label)}</span>
}
