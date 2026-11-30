import { useState } from 'react'

import { useServices } from '@/app/services'
import type { BookView } from '@/domain/bookView'
import { needsStartCheck, parsePageInput } from '@/domain/sessions'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { Input } from '@/ui/components/ui/input'

const sc = t.screens.log.startCheck

/**
 * Quick "I'm on page N" input; also accepts a percentage. Offers "Mark as
 * finished" at the last page. The first log of a read asks whether the pages
 * were read just now or before the book was added, so pages read earlier
 * don't fill this week's goal.
 */
export function LogPageForm({ book }: { book: BookView }) {
  const { library } = useServices()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()
  const [reachedEnd, setReachedEnd] = useState(false)
  const [message, setMessage] = useState<string>()
  /** The page waiting for the first-log question to be answered. */
  const [pending, setPending] = useState<number>()
  const id = `log-${book.entry.id}`

  async function log(page: number) {
    const result = await library.logPage(book.entry.id, page)
    if (!result.ok) return setError(result.error.message)
    setError(undefined)
    setValue('')
    setPending(undefined)
    setMessage(t.screens.log.logged(result.session.pagesRead))
    setReachedEnd(result.reachedEnd)
  }

  /** Saves `before` as the place the reader was on when adding the book, then logs the rest if any. */
  async function startFrom(before: number, page: number) {
    const result = await library.setStartPage(book.entry.id, before)
    if (!result.ok) return setError(result.error.message)
    if (page > before) return log(page)
    setError(undefined)
    setValue('')
    setPending(undefined)
    setMessage(sc.placeSaved(before))
    setReachedEnd(result.reachedEnd)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const page = parsePageInput(value, book.edition.pageCount)
    if (page === null) return setError(t.screens.log.invalid)
    if (page > 0 && needsStartCheck(book.openRead, book.openSessions)) {
      setError(undefined)
      return setPending(page)
    }
    await log(page)
  }

  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={submit} className="flex items-end gap-2">
        <label htmlFor={id} className="flex flex-1 flex-col gap-1 text-sm font-medium">
          {t.screens.log.label}
          <Input
            id={id}
            inputMode="numeric"
            placeholder={String(book.currentPage || '')}
            value={value}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-msg`}
            onChange={(e) => {
              setValue(e.target.value)
              setPending(undefined)
            }}
          />
        </label>
        <Button type="submit" disabled={!value.trim() || pending !== undefined}>
          {t.screens.log.submit}
        </Button>
      </form>
      {pending !== undefined ? (
        <StartCheck page={pending} onNow={() => log(pending)} onBefore={(before) => startFrom(before, pending)} onCancel={() => setPending(undefined)} error={error} />
      ) : (
        <p id={`${id}-msg`} role={error ? 'alert' : 'status'} className={error ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
          {error ?? message ?? t.screens.log.hint}
        </p>
      )}
      {reachedEnd && (
        <div className="flex items-center justify-between gap-2 rounded-md bg-muted p-2 text-sm">
          <span>{t.screens.log.reachedEnd}</span>
          <Button size="sm" onClick={() => library.changeStatus(book.entry.id, 'finished').then(() => setReachedEnd(false))}>
            {t.screens.log.markFinished}
          </Button>
        </div>
      )}
    </div>
  )
}

/** "Did you read all N pages just now?" with now / before / some of each. */
function StartCheck({
  page,
  onNow,
  onBefore,
  onCancel,
  error,
}: {
  page: number
  onNow: () => unknown
  onBefore: (before: number) => unknown
  onCancel: () => void
  error?: string
}) {
  const [mixed, setMixed] = useState(false)
  const [before, setBefore] = useState('')
  const beforePage = /^\d+$/.test(before.trim()) ? Number(before) : NaN
  const mixedId = `start-before-${page}`
  return (
    <div role="group" aria-label={sc.question(page)} className="animate-rise flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
      <p className="font-medium">{sc.question(page)}</p>
      <p className="text-xs text-muted-foreground">{sc.why}</p>
      {mixed ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (beforePage > 0 && beforePage < page) onBefore(beforePage)
          }}
        >
          <label htmlFor={mixedId} className="flex flex-1 flex-col gap-1 text-xs font-medium">
            {sc.mixedLabel}
            <Input id={mixedId} inputMode="numeric" autoFocus value={before} onChange={(e) => setBefore(e.target.value)} />
          </label>
          <Button type="submit" size="sm" disabled={!(beforePage > 0 && beforePage < page)}>
            {sc.mixedSubmit}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onNow}>
            {sc.now}
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBefore(page)}>
            {sc.before}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="-mx-3 -mb-2 flex flex-wrap">
        {!mixed && (
          <Button size="sm" variant="ghost" onClick={() => setMixed(true)}>
            {sc.mixed}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={onCancel}>
          {sc.cancel}
        </Button>
      </div>
    </div>
  )
}
