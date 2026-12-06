import { foldText } from './bookView'
import type { Note } from './types'

/** How a book's quote library is ordered: as they come in the book, or the latest saved first. */
export type QuoteOrder = 'page' | 'newest'

/** Orders a book's quotes; in book order, quotes without a page go last. */
export function sortQuotes(quotes: readonly Note[], order: QuoteOrder): Note[] {
  return [...quotes].sort((a, b) =>
    order === 'newest'
      ? b.createdAt.localeCompare(a.createdAt)
      : (a.page ?? Infinity) - (b.page ?? Infinity) || a.createdAt.localeCompare(b.createdAt),
  )
}

/** The latest quote saved, for the peek on the book page. */
export function latestQuote(quotes: readonly Note[]): Note | undefined {
  return sortQuotes(quotes, 'newest')[0]
}

/** The words of a search, folded like the text they are matched against. */
export function searchTerms(query: string): string[] {
  return foldText(query)
    .split(/[\s"“”‘’'.,;:!?()]+/)
    .filter(Boolean)
}

/** "p12", "p. 12" and "page 12" are searches for a page; returns its number. */
function pageQuery(query: string): number | undefined {
  const match = /^\s*(?:p\.?|page)\s*(\d+)\s*$/i.exec(query)
  return match ? Number(match[1]) : undefined
}

/**
 * The quotes that match a search: every word must appear in the quote (case and
 * accents ignored, so "aerlig" finds "ærlig"). A bare number also matches the
 * quote's page, and "p. 12" or "page 12" searches by page only.
 */
export function searchQuotes(quotes: readonly Note[], query: string): Note[] {
  if (!query.trim()) return [...quotes]
  const page = pageQuery(query)
  if (page !== undefined) return quotes.filter((q) => q.page === page)
  const terms = searchTerms(query)
  return quotes.filter((q) => {
    const text = foldText(q.text)
    return terms.every((term) => text.includes(term) || (/^\d+$/.test(term) && q.page === Number(term)))
  })
}

/**
 * Where the search words appear in a quote, as [start, end) ranges in the
 * original text, merged and in order, for highlighting. Works on the folded
 * text and maps back, since folding can change a character's length (æ to ae).
 */
export function matchRanges(text: string, query: string): [number, number][] {
  if (pageQuery(query) !== undefined) return []
  const terms = searchTerms(query)
  if (!terms.length) return []
  // Fold one character at a time, remembering which original character each folded one came from.
  let folded = ''
  const origin: number[] = []
  for (let i = 0; i < text.length; ) {
    const char = String.fromCodePoint(text.codePointAt(i)!)
    const piece = foldText(char)
    folded += piece
    for (let k = 0; k < piece.length; k++) origin.push(i)
    i += char.length
  }
  const ranges: [number, number][] = []
  for (const term of terms) {
    for (let at = folded.indexOf(term); at !== -1; at = folded.indexOf(term, at + term.length)) {
      const start = origin[at]!
      const last = origin[at + term.length - 1]!
      ranges.push([start, last + String.fromCodePoint(text.codePointAt(last)!).length])
    }
  }
  ranges.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const range of ranges) {
    const previous = merged.at(-1)
    if (previous && range[0] <= previous[1]) previous[1] = Math.max(previous[1], range[1])
    else merged.push([...range])
  }
  return merged
}
