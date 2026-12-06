/**
 * Book quotes from the beagle buddy (design doc, Beagle buddy > Book quotes).
 * The quotes come from public-domain books only and ship with the app, so they
 * work offline. Everything here is pure; the data itself is in quoteData.ts and
 * loaded lazily with loadQuotes().
 */
import { foldText } from './bookView'
import { QUOTE_THEMES, type QuoteData, type QuoteTheme, type Quote, type QuoteBook } from './quoteTypes'
import type { StatBook } from './stats/model'
import type { Note } from './types'

export { QUOTE_THEMES, type Quote, type QuoteBook, type QuoteData, type QuoteTheme } from './quoteTypes'

/** Settings key for the buddy's quotes: on or off, and the favourite themes. */
export const SETTING_BUDDY_QUOTES = 'buddyQuotes'

export interface QuoteSettings {
  /** Quotes from the classic books that ship with the app. */
  enabled: boolean
  /** Favourite themes for the classic quotes; empty means every theme. */
  themes: QuoteTheme[]
  /** Quotes the reader saved on their own books (notes of kind 'quote'). */
  saved: boolean
}

export const DEFAULT_QUOTE_SETTINGS: QuoteSettings = { enabled: true, themes: [], saved: true }

const isTheme = (t: unknown): t is QuoteTheme => (QUOTE_THEMES as readonly unknown[]).includes(t)

/** Reads the stored setting, falling back to quotes on with every theme. */
export function parseQuoteSettings(value: unknown): QuoteSettings {
  if (!value || typeof value !== 'object') return DEFAULT_QUOTE_SETTINGS
  const v = value as Partial<Record<keyof QuoteSettings, unknown>>
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : true,
    themes: Array.isArray(v.themes) ? QUOTE_THEMES.filter((t) => (v.themes as unknown[]).includes(t)) : [],
    saved: typeof v.saved === 'boolean' ? v.saved : true,
  }
}

/** The quote book, in its own chunk. */
export async function loadQuotes(): Promise<QuoteData> {
  return (await import('./quoteData')).QUOTE_DATA
}

/** Quotes on any of the favourite themes; every quote when none are picked. */
export function quotesFor(data: QuoteData, themes: readonly QuoteTheme[]): Quote[] {
  const wanted = themes.filter(isTheme)
  if (wanted.length === 0) return data.quotes
  return data.quotes.filter((q) => q.themes.some((t) => wanted.includes(t)))
}

/** The theme to show with a quote: the first favourite it matches, else its own first theme. */
export function quoteTheme(quote: Quote, favourites: readonly QuoteTheme[]): QuoteTheme {
  return quote.themes.find((t) => favourites.includes(t)) ?? quote.themes[0]!
}

/** Settings key for the ids of the quotes shown most recently, oldest first, kept across visits. */
export const SETTING_QUOTE_HISTORY = 'buddyQuoteHistory'
/** How many shown quotes to remember: more than the whole quote book, so every quote gets its turn. */
export const QUOTE_HISTORY_SIZE = 500

/** Reads the stored history, dropping anything that is not a list of ids. */
export function parseQuoteHistory(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

/**
 * The next quote, at random: one not shown before if there is any, otherwise one
 * from the half of the pool that was shown longest ago. So a visit never replays
 * the last visit's quotes, and favourite themes with few quotes still mix them up.
 */
export function pickQuote<Q extends { id: string }>(pool: readonly Q[], history: readonly string[], random: () => number = Math.random): Q | undefined {
  if (pool.length === 0) return undefined
  const lastSeen = new Map(history.map((id, i) => [id, i]))
  const fresh = pool.filter((q) => !lastSeen.has(q.id))
  const candidates = fresh.length
    ? fresh
    : [...pool].sort((a, b) => lastSeen.get(a.id)! - lastSeen.get(b.id)!).slice(0, Math.max(1, Math.floor(pool.length / 2)))
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))]
}

/** A quote the reader saved on one of their books, ready for the buddy to read out. */
export interface SavedQuote {
  /** `saved:<note id>`, so it shares the shown-quotes history with the classic quotes without clashing. */
  id: string
  noteId: string
  entryId: string
  text: string
  page?: number
  title: string
  author?: string
}

/** Saved quotes get ids with this prefix in the shown-quotes history. */
export const SAVED_QUOTE_PREFIX = 'saved:'
/** Longer saved quotes are cut at a word near this many characters, so the bubble stays readable. */
export const SAVED_QUOTE_MAX = 280

/** The reader's saved quotes on books still in the library, newest first. Empty quotes are skipped. */
export function savedQuotes(notes: readonly Note[], books: readonly StatBook[]): SavedQuote[] {
  const byEntry = new Map(books.map((b) => [b.entry.id, b]))
  const quotes: SavedQuote[] = []
  for (const note of [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const book = byEntry.get(note.entryId)
    const text = note.kind === 'quote' ? savedQuoteText(note.text) : ''
    if (!book || !text) continue
    quotes.push({ id: SAVED_QUOTE_PREFIX + note.id, noteId: note.id, entryId: note.entryId, text, page: note.page, title: book.title, author: book.authors[0]?.name })
  }
  return quotes
}

/**
 * A saved quote as the buddy says it: simple markdown marks and stray quotation
 * marks around the whole text dropped, spaces tidied (line breaks kept, for
 * poems), and long passages cut at a word with an ellipsis.
 */
export function savedQuoteText(text: string, max = SAVED_QUOTE_MAX): string {
  let clean = text
    .replace(/(\*\*|__|\*|`)/g, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const wrapped = /^["“‘'](.*)["”’']$/s.exec(clean)
  if (wrapped && !/["“”]/.test(wrapped[1]!)) clean = wrapped[1]!.trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const space = cut.search(/\s\S*$/)
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, '')}…`
}

/** How often a quote turn goes to the reader's own quotes when there are classic ones too: more saved quotes, more often, up to half. */
export function savedQuoteShare(savedCount: number): number {
  return Math.min(0.5, savedCount / 8)
}

/** A quote for the buddy's bubble: from the classic books or from the reader's own saved quotes. */
export type BuddyQuote = { kind: 'classic'; quote: Quote } | { kind: 'saved'; quote: SavedQuote }

/**
 * The next quote for the buddy. With both kinds on hand, the reader's own quotes
 * get a share of the turns that grows with how many there are (a handful of saved
 * quotes would otherwise come round every other minute); within each kind the
 * pick is random and avoids the quotes shown lately.
 */
export function pickBuddyQuote(
  classic: readonly Quote[],
  saved: readonly SavedQuote[],
  history: readonly string[],
  random: () => number = Math.random,
): BuddyQuote | undefined {
  const useSaved = saved.length > 0 && (classic.length === 0 || random() < savedQuoteShare(saved.length))
  if (useSaved) {
    const quote = pickQuote(saved, history, random)
    return quote && { kind: 'saved', quote }
  }
  const quote = pickQuote(classic, history, random)
  return quote && { kind: 'classic', quote }
}

/** The history with a quote just shown added at the end. */
export function rememberQuote(history: readonly string[], id: string, size = QUOTE_HISTORY_SIZE): string[] {
  return [...history.filter((h) => h !== id), id].slice(-size)
}

/**
 * The buddy's speech bubble takes turns: its own line, then a quote, then its own
 * line again. A fresh milestone always gets the first turn, so a cheer is never
 * pushed aside by a quote. Otherwise, on about one day in three the first thing
 * it says is a quote.
 */
export function isQuoteTurn(turn: number, daySeed: number, hasMilestone: boolean): boolean {
  const opensWithQuote = !hasMilestone && daySeed % 3 === 0
  return (turn + (opensWithQuote ? 1 : 0)) % 2 === 1
}

/** The library book a quote comes from, matched on title and author, if the reader has it. */
export function bookInLibrary(book: QuoteBook, books: readonly StatBook[]): StatBook | undefined {
  const title = simple(book.title)
  const surname = simple(book.author.split(' ').at(-1) ?? '')
  return books.find((b) => simple(b.title) === title && b.authors.some((a) => simple(a.name).includes(surname)))
}

const simple = (text: string) =>
  foldText(text)
    .replace(/^(the|a|an)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Search text for finding the book on Open Library. */
export const quoteSearchText = (book: QuoteBook) => `${book.title} ${book.author}`
