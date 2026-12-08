import { BookOpen } from 'lucide-react'
import { Link } from 'react-router'

import { t } from '@/i18n'
import { useStatsModel } from '@/ui/hooks/useStats'

/** Links to the books a dream is about. */
export function DreamBooks({ entryIds }: { entryIds: readonly string[] }) {
  const model = useStatsModel()
  const books = entryIds.flatMap((id) => model?.books.find((b) => b.entry.id === id) ?? [])
  if (books.length === 0) return null
  return (
    <ul aria-label={t.dreams.featuring} className="mt-3 flex flex-wrap gap-2">
      {books.map((book) => (
        <li key={book.entry.id}>
          <Link
            to={`/book/${book.entry.id}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium shadow-sm transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <BookOpen aria-hidden className="size-3.5 shrink-0 text-primary" />
            <span className="truncate">{book.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
