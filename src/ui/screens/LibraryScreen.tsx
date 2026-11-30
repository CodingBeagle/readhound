import { BookPlus, Layers, LayoutGrid, Library as ShelfIcon, List, ScanBarcode, Sparkles, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { filterBooks, sortBooks, type LibrarySort } from '@/domain/bookView'
import type { Status } from '@/domain/types'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { Bookshelf } from '@/ui/books/Bookshelf'
import { BookGridItem, BookListItem } from '@/ui/books/BookListItem'
import { Button } from '@/ui/components/ui/button'
import { Input, Select } from '@/ui/components/ui/input'
import { useCollections } from '@/ui/hooks/useCollections'
import { useLibrary } from '@/ui/hooks/useLibrary'
import { useSeriesNames } from '@/ui/hooks/useSeries'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { ScanDialog } from '@/ui/scan/ScanDialog'
import { BookSearchResults } from '@/ui/search/BookSearchResults'

const STATUS_FILTERS: { value: Status | ''; label: string }[] = [
  { value: '', label: t.screens.library.all },
  { value: 'to_read', label: t.status.to_read },
  { value: 'reading', label: t.status.reading },
  { value: 'finished', label: t.status.finished },
  { value: 'dnf', label: t.screens.library.dnfPile },
]
const VIEWS = [
  { value: 'list', label: t.screens.library.list, Icon: List },
  { value: 'grid', label: t.screens.library.grid, Icon: LayoutGrid },
  { value: 'shelf', label: t.screens.library.shelf, Icon: ShelfIcon },
] as const
type View = (typeof VIEWS)[number]['value']
const isView = (v: string | null): v is View => VIEWS.some((x) => x.value === v)

const SORTS = Object.entries(t.screens.library.sorts) as [LibrarySort, string][]

export function LibraryScreen() {
  const books = useLibrary()
  // Filters live in the URL so they survive navigating to a book and back.
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as Status | ''
  const sort = (params.get('sort') ?? 'added') as LibrarySort
  const rawView = params.get('view')
  const view: View = isView(rawView) ? rawView : 'list'
  const text = params.get('q') ?? ''
  const language = params.get('lang') ?? ''
  const listId = params.get('list') ?? ''
  const categoryId = params.get('cat') ?? ''
  const seriesId = params.get('series') ?? ''
  const owned = params.get('owned') === '1'
  // The add box at the top searches Open Library. While `find` is in the URL (even empty), its results replace the library list.
  const finding = params.has('find')
  const findText = params.get('find') ?? ''
  const scanning = params.has('scan')
  const navigate = useNavigate()
  const collections = useCollections()
  const seriesNames = useSeriesNames()

  const set = (key: string, value: string) =>
    setParams(
      (p) => {
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )
  const setFind = (value: string | undefined) =>
    setParams(
      (p) => {
        if (value === undefined) p.delete('find')
        else p.set('find', value)
        return p
      },
      { replace: true },
    )
  // Pushed, so the phone's back button closes the scanner.
  const openScanner = () =>
    setParams((p) => {
      p.set('scan', '1')
      return p
    })

  const languages = useMemo(() => [...new Set((books ?? []).map((b) => b.edition.language).filter((l): l is string => Boolean(l)))].sort(), [books])
  const listEntryIds = useMemo(
    () => (listId && collections ? new Set(collections.listItems.filter((i) => i.listId === listId).map((i) => i.entryId)) : undefined),
    [listId, collections],
  )
  const shown = useMemo(
    () =>
      books
        ? sortBooks(
            filterBooks(books, {
              status: status || undefined,
              text,
              language: language || undefined,
              categoryId: categoryId || undefined,
              listEntryIds,
              seriesId: seriesId || undefined,
              owned,
            }),
            sort,
          )
        : [],
    [books, status, text, language, categoryId, listEntryIds, seriesId, owned, sort],
  )

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <ScreenHeader title={t.screens.library.title} />
        <div className="flex shrink-0 gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/for-you">
              <Sparkles />
              {t.recommendations.libraryLink}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/series">
              <Layers />
              {t.series.libraryLink}
            </Link>
          </Button>
        </div>
      </div>
      <section aria-labelledby="library-add-heading" className="surface mb-6 p-3">
        <h2 id="library-add-heading" className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <BookPlus aria-hidden className="size-3.5" />
          {t.screens.library.addTitle}
        </h2>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              type="search"
              enterKeyHint="search"
              autoFocus={finding && !findText}
              aria-label={t.screens.search.label}
              placeholder={t.screens.search.placeholder}
              value={findText}
              onChange={(e) => setFind(e.target.value)}
              className={cn('[&::-webkit-search-cancel-button]:appearance-none', finding && 'pr-11')}
            />
            {finding && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-0 right-0 size-11"
                aria-label={t.screens.search.close}
                onClick={() => setFind(undefined)}
              >
                <X />
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" className="h-11 shrink-0" aria-label={t.scan.open} onClick={openScanner}>
            <ScanBarcode />
            {t.scan.short}
          </Button>
        </div>
      </section>
      {scanning && <ScanDialog onClose={() => navigate(-1)} onIsbn={(isbn) => navigate(`/add/isbn/${isbn}`, { replace: true })} />}
      {finding ? <BookSearchResults text={findText} /> : libraryContents()}
    </>
  )

  // A plain function, not a component, so the filter box keeps focus while typing.
  function libraryContents() {
    return (
      <section aria-labelledby="library-books-heading">
        {/* The split between adding books and the library itself: a heading with a fading rule. */}
        <div className="mb-3 flex items-center gap-3">
          <h2 id="library-books-heading" className="title text-xl">
            {t.screens.library.yourBooks}
          </h2>
          <span aria-hidden data-perch="moth" className="h-0.5 flex-1 rounded-full bg-gradient-to-r from-primary/50 via-border to-transparent" />
        </div>
        {/* Room above and below so the active chip's glow isn't clipped; no scroll bar line under the chips. */}
        <div role="group" aria-label={t.screens.book.statusLabel} className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4 py-1.5">
          {STATUS_FILTERS.map((f) => (
            <Button
              key={f.value}
              size="sm"
              variant={status === f.value ? 'default' : 'outline'}
              aria-pressed={status === f.value}
              onClick={() => set('status', f.value)}
              className="rounded-full"
            >
              {f.label}
            </Button>
          ))}
          {/* Owned combines with any status: Owned + To read is the shelf of owned books not yet read. */}
          <span aria-hidden className="my-1 w-px shrink-0 bg-border" />
          <Button
            size="sm"
            variant={owned ? 'default' : 'outline'}
            aria-pressed={owned}
            onClick={() => set('owned', owned ? '' : '1')}
            className="rounded-full"
          >
            {t.owned.filter}
          </Button>
        </div>
        <Input
          type="search"
          aria-label={t.screens.library.filter}
          placeholder={t.screens.library.filter}
          value={text}
          onChange={(e) => set('q', e.target.value)}
          className="mb-2"
        />
        {collections && (collections.lists.length > 0 || collections.categories.length > 0) && (
          <div className="mb-2 flex gap-2">
            {collections.lists.length > 0 && (
              <Select aria-label={t.screens.library.listFilter} value={listId} onChange={(e) => set('list', e.target.value)} className="min-w-0 flex-1">
                <option value="">{t.screens.library.anyList}</option>
                {collections.lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
            {collections.categories.length > 0 && (
              <Select aria-label={t.screens.library.categoryFilter} value={categoryId} onChange={(e) => set('cat', e.target.value)} className="min-w-0 flex-1">
                <option value="">{t.screens.library.anyCategory}</option>
                {collections.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}
        {seriesNames && seriesNames.length > 0 && (
          <Select aria-label={t.series.filter} value={seriesId} onChange={(e) => set('series', e.target.value)} className="mb-2">
            <option value="">{t.series.anySeries}</option>
            {seriesNames.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        )}
        <div className="mb-4 flex gap-2">
          <Select aria-label={t.screens.library.sort} value={sort} onChange={(e) => set('sort', e.target.value)} className="min-w-0 flex-1">
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          {languages.length > 1 && (
            <Select aria-label={t.screens.book.language} value={language} onChange={(e) => set('lang', e.target.value)} className="w-28 shrink-0">
              <option value="">{t.screens.book.language}</option>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </div>

        {books && books.length === 0 && <EmptyState>{t.screens.library.empty}</EmptyState>}
        {books && books.length > 0 && shown.length === 0 && <EmptyState>{t.screens.library.noMatches}</EmptyState>}
        {shown.length > 0 && (
          <>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {t.screens.library.count(shown.length)}
              </p>
              <div role="group" aria-label={t.screens.library.view} className="flex shrink-0 gap-0.5 rounded-lg border bg-background p-0.5">
                {VIEWS.map(({ value, label, Icon }) => (
                  <Button
                    key={value}
                    variant={view === value ? 'default' : 'ghost'}
                    size="icon"
                    className="size-11 rounded-md"
                    aria-label={label}
                    aria-pressed={view === value}
                    onClick={() => set('view', value === 'list' ? '' : value)}
                  >
                    <Icon />
                  </Button>
                ))}
              </div>
            </div>
            {view === 'shelf' ? (
              <Bookshelf books={shown} />
            ) : (
              <ul className={cn(view === 'grid' ? 'grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5' : 'flex flex-col gap-1')}>
                {shown.map((book) => (
                  <li key={book.entry.id}>{view === 'grid' ? <BookGridItem book={book} /> : <BookListItem book={book} />}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    )
  }
}
