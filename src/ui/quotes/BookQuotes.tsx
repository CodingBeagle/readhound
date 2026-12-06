import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Quote } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { ocrLanguageFor } from '@/domain/ocr'
import { latestQuote } from '@/domain/quoteLibrary'
import { t } from '@/i18n'
import { QuoteSavedStatus } from '@/ui/books/Notes'

import { PageQuotePicker } from './PageQuotePicker'
import { quoteLibraryPath } from './paths'

const l = t.quoteLibrary

/**
 * Quotes on the book page: a card into the book's quote library with a peek at
 * the latest quote, and the quick "Quote from a photo" buttons.
 */
export function BookQuotes({ entryId, pageCount, language, currentPage }: { entryId: string; pageCount?: number; language?: string; currentPage?: number }) {
  const { db, collections } = useServices()
  const quotes = useLiveQuery(async () => (await db.notes.where('entryId').equals(entryId).toArray()).filter((n) => n.kind === 'quote'), [db, entryId])
  const [saved, setSaved] = useState(false)
  if (!quotes) return null
  const latest = latestQuote(quotes)

  return (
    <div className="flex flex-col gap-3">
      <Link
        to={quoteLibraryPath(entryId)}
        aria-label={l.open(quotes.length)}
        data-testid="quote-library-card"
        className="group flex items-center gap-3 surface p-3 transition-colors hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
          <Quote className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span className="font-semibold">{l.title}</span>
            <span className="text-sm text-muted-foreground">{l.count(quotes.length)}</span>
          </span>
          {latest ? (
            <span className="line-clamp-2 font-display text-sm text-muted-foreground italic">“{latest.text}”</span>
          ) : (
            <span className="text-sm text-muted-foreground">{l.emptyPeek}</span>
          )}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
      <PageQuotePicker
        language={ocrLanguageFor(language)}
        page={currentPage || undefined}
        pageCount={pageCount}
        onSave={async ({ text, page }) => {
          await collections.addNote(entryId, { kind: 'quote', text, page })
          setSaved(true)
        }}
      />
      {saved && <QuoteSavedStatus entryId={entryId} />}
    </div>
  )
}
