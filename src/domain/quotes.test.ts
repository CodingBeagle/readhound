import { QUOTE_DATA } from './quoteData'
import {
  bookInLibrary,
  isQuoteTurn,
  parseQuoteSettings,
  QUOTE_THEMES,
  quotesFor,
  quoteTheme,
  parseQuoteHistory,
  pickBuddyQuote,
  pickQuote,
  rememberQuote,
  savedQuotes,
  savedQuoteShare,
  savedQuoteText,
  type QuoteData,
} from './quotes'
import type { StatBook } from './stats/model'
import type { Note } from './types'

describe('the quote book', () => {
  const { books, quotes } = QUOTE_DATA

  it('has a few hundred quotes with unique ids, known books and known themes', () => {
    expect(quotes.length).toBeGreaterThanOrEqual(300)
    expect(new Set(quotes.map((q) => q.id)).size).toBe(quotes.length)
    for (const q of quotes) {
      expect(books[q.book], q.id).toBeDefined()
      expect(q.themes.length, q.id).toBeGreaterThan(0)
      for (const t of q.themes) expect(QUOTE_THEMES, q.id).toContain(t)
    }
  })

  it('has no quote twice', () => {
    const fold = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '')
    expect(new Set(quotes.map((q) => fold(q.text))).size).toBe(quotes.length)
  })

  it('gives every theme enough quotes to pick from', () => {
    for (const theme of QUOTE_THEMES) expect(quotesFor(QUOTE_DATA, [theme]).length, theme).toBeGreaterThanOrEqual(15)
  })

  it('uses every book it lists, each a public-domain text on Project Gutenberg', () => {
    const used = new Set(quotes.map((q) => q.book))
    for (const [key, book] of Object.entries(books)) {
      expect(used.has(key), key).toBe(true)
      expect(book.gutenberg).toBeGreaterThan(0)
      // Published before 1929 and by authors (and translators) long gone: public domain.
      expect(book.year, key).toBeLessThan(1929)
    }
  })

  it('writes quotes with typographic marks and tidy spacing', () => {
    for (const q of quotes) {
      expect(q.text, q.id).not.toMatch(/["']|--|\s{2}|^\s|\s$/)
      expect(q.text, q.id).toMatch(/^[A-Z‘“’(]/)
    }
  })
})

describe('quote settings', () => {
  it('defaults to quotes on with every theme', () => {
    expect(parseQuoteSettings(undefined)).toEqual({ enabled: true, themes: [], saved: true })
    expect(parseQuoteSettings('nonsense')).toEqual({ enabled: true, themes: [], saved: true })
    // Settings saved before saved quotes existed read them back as on.
    expect(parseQuoteSettings({ enabled: false, themes: [] }).saved).toBe(true)
    expect(parseQuoteSettings({ enabled: true, themes: [], saved: false }).saved).toBe(false)
  })

  it('keeps known themes only, in the usual order', () => {
    expect(parseQuoteSettings({ enabled: false, themes: ['hope', 'bogus', 'love'] })).toEqual({ enabled: false, themes: ['love', 'hope'], saved: true })
  })
})

const data: QuoteData = {
  books: { b: { title: 'Pride and Prejudice', author: 'Jane Austen', year: 1813, gutenberg: 1342 } },
  quotes: [
    { id: 'a', book: 'b', themes: ['love'], text: 'A.' },
    { id: 'b', book: 'b', themes: ['grief', 'hope'], text: 'B.' },
    { id: 'c', book: 'b', themes: ['wisdom'], text: 'C.' },
  ],
}

describe('picking quotes', () => {
  it('keeps quotes on any favourite theme, or all of them with none picked', () => {
    expect(quotesFor(data, []).map((q) => q.id)).toEqual(['a', 'b', 'c'])
    expect(quotesFor(data, ['hope', 'love']).map((q) => q.id)).toEqual(['a', 'b'])
  })

  it('labels a quote with the favourite theme it matched', () => {
    expect(quoteTheme(data.quotes[1]!, ['hope'])).toBe('hope')
    expect(quoteTheme(data.quotes[1]!, [])).toBe('grief')
  })

  it('picks a quote not shown before, at random', () => {
    expect(pickQuote(data.quotes, ['a', 'c'], () => 0.99)?.id).toBe('b')
    const picks = new Set(Array.from({ length: 40 }, () => pickQuote(data.quotes, [])?.id))
    expect(picks.size).toBeGreaterThan(1)
    expect(pickQuote([], [])).toBeUndefined()
  })

  it('once every quote was shown, picks from the half shown longest ago', () => {
    // History is oldest first: b was shown longest ago, a most recently.
    expect(pickQuote(data.quotes, ['b', 'c', 'a'], () => 0.99)?.id).toBe('b')
    expect(pickQuote(data.quotes, ['c', 'b', 'a'], () => 0)?.id).toBe('c')
  })

  it('goes through a whole theme before repeating a quote, across visits', () => {
    const pool = QUOTE_DATA.quotes
    let history: string[] = []
    for (let i = 0; i < pool.length; i++) history = rememberQuote(history, pickQuote(pool, history)!.id)
    expect(new Set(history).size).toBe(pool.length)
  })

  it('remembers the latest quotes, without duplicates, up to a limit', () => {
    expect(rememberQuote(['a', 'b'], 'a')).toEqual(['b', 'a'])
    expect(rememberQuote(['a', 'b', 'c'], 'd', 3)).toEqual(['b', 'c', 'd'])
    expect(parseQuoteHistory(['a', 2, 'b'])).toEqual(['a', 'b'])
    expect(parseQuoteHistory('nope')).toEqual([])
  })

  it('takes turns with the buddy’s own lines, and lets a milestone go first', () => {
    // Days whose seed is not a multiple of three open with the buddy's own line.
    expect([0, 1, 2, 3].map((n) => isQuoteTurn(n, 1, false))).toEqual([false, true, false, true])
    // The others open with a quote.
    expect([0, 1, 2, 3].map((n) => isQuoteTurn(n, 3, false))).toEqual([true, false, true, false])
    // A fresh milestone always gets the first word.
    expect([0, 1, 2, 3].map((n) => isQuoteTurn(n, 3, true))).toEqual([false, true, false, true])
  })

  it('finds the quoted book in the library by title and author', () => {
    const book = (title: string, author: string) => ({ title, authors: [{ id: 'x', name: author }] }) as StatBook
    const library = [book('Emma', 'Jane Austen'), book('Pride & Prejudice', 'Austen, Jane'), book('Pride and prejudice', 'Jane Austen')]
    expect(bookInLibrary(data.books.b!, library)).toBe(library[2])
    expect(bookInLibrary(data.books.b!, [library[0]!])).toBeUndefined()
  })
})

describe('saved quotes', () => {
  const book = (id: string, title: string, author?: string) =>
    ({ entry: { id }, title, authors: author ? [{ id: 'a', name: author }] : [] }) as unknown as StatBook
  const note = (id: string, entryId: string, text: string, extra: Partial<Note> = {}): Note => ({
    id,
    entryId,
    kind: 'quote',
    text,
    createdAt: `2026-01-0${id.length}T10:00:00Z`,
    updatedAt: '2026-01-01T10:00:00Z',
    ...extra,
  })
  const library = [book('e1', 'Dune', 'Frank Herbert'), book('e2', 'Untitled notes')]

  it('reads quotes on books in the library, newest first, skipping notes and empty or orphaned quotes', () => {
    const notes = [
      note('n', 'e1', 'Fear is the mind-killer.', { page: 8 }),
      note('nn', 'e2', 'Second.'),
      note('nnn', 'e1', 'Just a note.', { kind: 'note' }),
      note('nnnn', 'e1', '   '),
      note('nnnnn', 'gone', 'From a deleted book.'),
    ]
    expect(savedQuotes(notes, library)).toEqual([
      { id: 'saved:nn', noteId: 'nn', entryId: 'e2', text: 'Second.', page: undefined, title: 'Untitled notes', author: undefined },
      { id: 'saved:n', noteId: 'n', entryId: 'e1', text: 'Fear is the mind-killer.', page: 8, title: 'Dune', author: 'Frank Herbert' },
    ])
  })

  it('tidies the text: markdown marks, wrapping quotation marks and spaces, keeping line breaks', () => {
    expect(savedQuoteText('“I must  **not** fear.”')).toBe('I must not fear.')
    expect(savedQuoteText('> Line one  \n>   line two\n\n\n\nAfter')).toBe('Line one\nline two\n\nAfter')
    // Quotation marks inside the quote stay.
    expect(savedQuoteText('“Yes,” she said. “No.”')).toBe('“Yes,” she said. “No.”')
  })

  it('cuts long quotes at a word with an ellipsis', () => {
    const long = 'word '.repeat(100).trim()
    const cut = savedQuoteText(long, 50)
    expect(cut.length).toBeLessThanOrEqual(51)
    expect(cut).toMatch(/word…$/)
  })

  it('gives saved quotes more turns the more there are, up to half', () => {
    expect(savedQuoteShare(0)).toBe(0)
    expect(savedQuoteShare(1)).toBe(0.125)
    expect(savedQuoteShare(4)).toBe(0.5)
    expect(savedQuoteShare(40)).toBe(0.5)
  })

  it('mixes saved quotes in with the classic ones', () => {
    const saved = savedQuotes([note('n', 'e1', 'Mine.'), note('nn', 'e1', 'Also mine.')], library)
    // First draw decides the kind: below the share (2/8) is a saved quote.
    expect(pickBuddyQuote(data.quotes, saved, [], () => 0.1)?.kind).toBe('saved')
    expect(pickBuddyQuote(data.quotes, saved, [], () => 0.9)?.kind).toBe('classic')
    // With only one kind on hand, that kind it is.
    expect(pickBuddyQuote([], saved, [], () => 0.9)?.kind).toBe('saved')
    expect(pickBuddyQuote(data.quotes, [], [], () => 0)?.kind).toBe('classic')
    expect(pickBuddyQuote([], [], [])).toBeUndefined()
    // Saved quotes share the history, so they do not repeat either.
    expect(pickBuddyQuote([], saved, ['saved:nn'], () => 0.9)?.quote.id).toBe('saved:n')
  })
})
