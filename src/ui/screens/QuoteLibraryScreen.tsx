import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Keyboard, Pencil, Quote, Search, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { useServices } from '@/app/services'
import { loadBook } from '@/db/queries'
import { ocrLanguageFor } from '@/domain/ocr'
import { matchRanges, searchQuotes, sortQuotes, type QuoteOrder } from '@/domain/quoteLibrary'
import type { Note } from '@/domain/types'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BackLink } from '@/ui/books/BackLink'
import { BookCover } from '@/ui/books/BookCover'
import { NoteForm } from '@/ui/books/Notes'
import { Button } from '@/ui/components/ui/button'
import { Input } from '@/ui/components/ui/input'
import { EmptyState } from '@/ui/layout/EmptyState'
import { PageQuotePicker } from '@/ui/quotes/PageQuotePicker'

const l = t.quoteLibrary
const ORDERS: QuoteOrder[] = ['page', 'newest']
const savedDate = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * A book's quote library: every quote saved for the book, in book order or
 * newest first, with a search over the words (and pages). Search, order and a
 * quote to scroll to (`?quote=<note id>`) live in the URL.
 */
export function QuoteLibraryScreen() {
  const { entryId = '' } = useParams()
  const { db, collections } = useServices()
  const data = useLiveQuery(() => loadBook(db, entryId), [db, entryId])
  const quotes = useLiveQuery(async () => (await db.notes.where('entryId').equals(entryId).toArray()).filter((n) => n.kind === 'quote'), [db, entryId])
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const order: QuoteOrder = params.get('order') === 'newest' ? 'newest' : 'page'
  const focusId = params.get('quote') ?? undefined
  const [typing, setTyping] = useState(false)
  const [status, setStatus] = useState<string>()

  const set = (key: string, value: string) =>
    setParams(
      (p) => {
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )

  if (data === undefined || quotes === undefined) return null
  if (data === null)
    return (
      <>
        <BackLink />
        <EmptyState>{t.screens.book.notFound}</EmptyState>
      </>
    )

  const { book } = data
  const shown = sortQuotes(searchQuotes(quotes, query), order)
  const added = (message: string) => {
    setStatus(message)
    // A new quote should be in view, so drop a search that would hide it.
    set('q', '')
  }

  return (
    <>
      <BackLink />
      <header className="mb-4 flex items-center gap-3">
        <Link to={`/book/${book.entry.id}`} className="shrink-0" tabIndex={-1} aria-hidden>
          <BookCover url={book.edition.coverUrl} title={book.edition.title} className="w-14 shadow-md" />
        </Link>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <Quote aria-hidden className="size-3.5" />
            {l.title}
          </p>
          <h1 className="title text-xl leading-tight">
            <Link to={`/book/${book.entry.id}`} className="hover:underline">
              {book.edition.title}
            </Link>
          </h1>
          <p className="text-sm text-muted-foreground">
            {[book.authorNames.join(', ') || t.common.unknownAuthor, l.count(quotes.length)].join(' · ')}
          </p>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        <PageQuotePicker
          compact
          buttonSize="sm"
          language={ocrLanguageFor(book.edition.language)}
          page={book.entry.status === 'reading' ? book.currentPage || undefined : undefined}
          pageCount={book.edition.pageCount}
          onSave={async ({ text, page }) => {
            await collections.addNote(book.entry.id, { kind: 'quote', text, page })
            added(t.pageQuotes.saved)
          }}
        >
          <Button type="button" size="sm" variant={typing ? 'default' : 'outline'} aria-expanded={typing} onClick={() => setTyping((v) => !v)}>
            <Keyboard />
            {l.typeQuote}
          </Button>
        </PageQuotePicker>
      </div>
      {typing && (
        <div className="mb-4 surface p-3">
          <NoteForm
            kind="quote"
            textLabel={t.pageQuotes.text}
            pageCount={book.edition.pageCount}
            submitLabel={t.pageQuotes.save}
            onCancel={() => setTyping(false)}
            onSubmit={async (input) => {
              await collections.addNote(book.entry.id, input)
              setTyping(false)
              added(t.pageQuotes.saved)
            }}
          />
        </div>
      )}
      <p role="status" className={cn('text-sm text-muted-foreground', status ? 'mb-3' : 'sr-only')}>
        {status}
      </p>

      {quotes.length === 0 ? (
        <EmptyState>{l.empty}</EmptyState>
      ) : (
        <>
          <div className="relative mb-2">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              enterKeyHint="search"
              aria-label={l.search}
              placeholder={l.searchHint}
              value={query}
              onChange={(e) => set('q', e.target.value)}
              className="pr-11 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query && (
              <Button type="button" variant="ghost" size="icon" className="absolute top-0 right-0 size-11" aria-label={l.clearSearch} onClick={() => set('q', '')}>
                <X />
              </Button>
            )}
          </div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" data-testid="quote-count">
              {query ? l.shown(shown.length, quotes.length) : l.count(quotes.length)}
            </p>
            <div role="group" aria-label={l.order} className="flex gap-1.5">
              {ORDERS.map((o) => (
                <Button
                  key={o}
                  size="sm"
                  variant={order === o ? 'default' : 'outline'}
                  aria-pressed={order === o}
                  className="rounded-full"
                  onClick={() => set('order', o === 'page' ? '' : o)}
                >
                  {l.orders[o]}
                </Button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <EmptyState>{l.noMatch(query.trim())}</EmptyState>
          ) : (
            <ul aria-label={l.title} className="tint-cycle flex flex-col gap-3">
              {shown.map((quote) => (
                <QuoteCard
                  key={quote.id}
                  quote={quote}
                  query={query}
                  pageCount={book.edition.pageCount}
                  focused={quote.id === focusId}
                  onStatus={setStatus}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

/** One saved quote: the words (search hits marked), page and date, and copy, edit and delete. */
function QuoteCard({
  quote,
  query,
  pageCount,
  focused,
  onStatus,
}: {
  quote: Note
  query: string
  pageCount?: number
  focused: boolean
  onStatus: (message: string) => void
}) {
  const { collections } = useServices()
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLLIElement>(null)

  // A quote opened from elsewhere (Zico's bubble) is scrolled to and lit up once.
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [focused])

  async function copy() {
    const page = quote.page !== undefined ? ` (${l.page(quote.page)})` : ''
    await navigator.clipboard?.writeText(`“${quote.text}”${page}`).catch(() => {})
    setCopied(true)
    onStatus(l.copied)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <li
      ref={ref}
      data-testid="library-quote"
      data-focused={focused || undefined}
      className={cn('surface relative p-4 transition-shadow', focused && 'ring-2 ring-primary/70 ring-offset-2 ring-offset-background')}
    >
      {mode === 'edit' ? (
        <NoteForm
          initial={quote}
          kind="quote"
          textLabel={t.pageQuotes.text}
          pageCount={pageCount}
          submitLabel={t.common.save}
          onCancel={() => setMode('view')}
          onSubmit={async (input) => {
            await collections.updateNote(quote.id, input)
            setMode('view')
          }}
        />
      ) : (
        <figure className="m-0">
          <Quote aria-hidden className="absolute top-2.5 right-2.5 size-5 rotate-180 text-primary/25" />
          <blockquote className="pr-5 font-display text-[1.05rem] leading-relaxed whitespace-pre-wrap">
            <Highlighted text={quote.text} query={query} />
          </blockquote>
          <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="text-xs text-muted-foreground">
              {[quote.page !== undefined ? l.page(quote.page) : l.noPage, l.savedOn(savedDate(quote.createdAt))].join(' · ')}
            </span>
            {mode === 'delete' ? (
              <span className="flex items-center gap-1">
                <span className="text-sm">{l.confirmDelete}</span>
                <Button size="sm" variant="ghost" onClick={() => setMode('view')}>
                  {l.keep}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    await collections.deleteNote(quote.id)
                    onStatus(l.deleted)
                  }}
                >
                  {t.common.delete}
                </Button>
              </span>
            ) : (
              <span className="-mr-2 -mb-2 flex">
                <Button variant="ghost" size="icon" aria-label={l.copy} onClick={() => void copy()}>
                  {copied ? <Check /> : <Copy />}
                </Button>
                <Button variant="ghost" size="icon" aria-label={l.edit} onClick={() => setMode('edit')}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" aria-label={l.delete} onClick={() => setMode('delete')}>
                  <Trash2 />
                </Button>
              </span>
            )}
          </figcaption>
        </figure>
      )}
    </li>
  )
}

/** The text with the search words marked. */
function Highlighted({ text, query }: { text: string; query: string }) {
  const ranges = matchRanges(text, query)
  if (!ranges.length) return <>{text}</>
  const parts: React.ReactNode[] = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) parts.push(text.slice(at, start))
    parts.push(
      <mark key={start} className="quote-hit">
        {text.slice(start, end)}
      </mark>,
    )
    at = end
  }
  parts.push(text.slice(at))
  return <>{parts}</>
}
