import type { Read, ReadingSession } from './types'

export type SessionError =
  | { code: 'negative_from'; message: string }
  | { code: 'not_forward'; message: string }
  | { code: 'beyond_page_count'; message: string; pageCount: number }
  | { code: 'behind_previous'; message: string; previous: ReadingSession }
  | { code: 'before_start'; message: string; startPage: number }

/**
 * Validation from "Logging progress": `0 ≤ fromPage < toPage ≤ pageCount`
 * (when the page count is known), and a session may not end before the
 * page the previous session reached; the user should edit that one instead.
 * Nor may it cover pages before the read's start page, which were read before
 * the book was added.
 */
export function validateSession(
  session: Pick<ReadingSession, 'fromPage' | 'toPage'>,
  pageCount: number | undefined,
  previous?: ReadingSession,
  startPage = 0,
): SessionError | null {
  if (previous && session.toPage < previous.toPage)
    return {
      code: 'behind_previous',
      message: `You were already on page ${previous.toPage}. Edit that session instead.`,
      previous,
    }
  if (startPage > 0 && session.fromPage < startPage)
    return {
      code: 'before_start',
      message: `You were already on page ${startPage} when you added the book. Log from there.`,
      startPage,
    }
  if (session.fromPage < 0) return { code: 'negative_from', message: 'The start page cannot be negative.' }
  if (session.toPage <= session.fromPage)
    return { code: 'not_forward', message: 'The end page must be after the start page.' }
  if (pageCount !== undefined && session.toPage > pageCount)
    return { code: 'beyond_page_count', message: `This edition has ${pageCount} pages.`, pageCount }
  return null
}

/** The page reached so far: the furthest `toPage` of the read's sessions, or the read's start page (0 if none). */
export function currentPage(sessions: readonly ReadingSession[], startPage = 0): number {
  return sessions.reduce((max, s) => Math.max(max, s.toPage), startPage)
}

/**
 * Whether `session` is the earliest of its read, picking up where the read
 * began (its start page, or 0): only such a session can become the start page.
 */
export function isFirstSession(session: ReadingSession, sessions: readonly ReadingSession[], startPage = 0): boolean {
  if (session.fromPage !== startPage) return false
  return sessions.every((s) => s.id === session.id || s.toPage > session.toPage)
}

/**
 * The first page log of a read should ask whether the pages were read just
 * now or before the book was added: true while the read has no sessions and
 * no start page yet.
 */
export function needsStartCheck(read: Pick<Read, 'outcome' | 'startPage'> | undefined, sessions: readonly ReadingSession[]): boolean {
  return read !== undefined && read.outcome === undefined && read.startPage === undefined && sessions.length === 0
}

/**
 * Whether `startedOn` is when the reader really began: not for imported reads
 * without a start date, nor for reads added partway through (their first
 * pages were read before). Time-to-finish, fast-read and wait stats use it.
 */
export function hasKnownStart(read: Pick<Read, 'startUnknown' | 'startPage'>): boolean {
  return !read.startUnknown && !(read.startPage && read.startPage > 0)
}

/** The session that reached the furthest page (latest by time on ties). */
export function lastSession(sessions: readonly ReadingSession[]): ReadingSession | undefined {
  return [...sessions].sort((a, b) => a.toPage - b.toPage || a.startedAt.localeCompare(b.startedAt)).at(-1)
}

/**
 * "I'm on page N" input, also accepting a percentage such as "45%",
 * converted with the effective page count. Returns null if it can't be read.
 */
export function parsePageInput(input: string, pageCount: number | undefined): number | null {
  const text = input.trim()
  const percent = text.match(/^(\d+(?:[.,]\d+)?)\s*%$/)
  if (percent) {
    if (!pageCount) return null
    const value = Number(percent[1]!.replace(',', '.'))
    if (value < 0 || value > 100) return null
    return Math.round((value / 100) * pageCount)
  }
  return /^\d+$/.test(text) ? Number(text) : null
}
