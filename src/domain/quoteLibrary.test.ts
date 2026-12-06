import { latestQuote, matchRanges, searchQuotes, sortQuotes } from './quoteLibrary'
import type { Note } from './types'

const quote = (id: string, text: string, page: number | undefined, createdAt: string): Note => ({
  id,
  entryId: 'e1',
  kind: 'quote',
  text,
  page,
  createdAt,
  updatedAt: createdAt,
})

const quotes = [
  quote('a', 'In a hole in the ground there lived a hobbit.', 1, '2026-01-03T10:00:00.000Z'),
  quote('b', 'Det er ærligt talt en grøn skov.', 120, '2026-01-01T10:00:00.000Z'),
  quote('c', 'Not all those who wander are lost.', undefined, '2026-01-05T10:00:00.000Z'),
  quote('d', 'It does not do to leave a live dragon out of your calculations.', 12, '2026-01-02T10:00:00.000Z'),
]
const ids = (notes: Note[]) => notes.map((n) => n.id)

describe('the quote library', () => {
  it('orders quotes by page, quotes without a page last, or newest first', () => {
    expect(ids(sortQuotes(quotes, 'page'))).toEqual(['a', 'd', 'b', 'c'])
    expect(ids(sortQuotes(quotes, 'newest'))).toEqual(['c', 'a', 'd', 'b'])
    expect(latestQuote(quotes)?.id).toBe('c')
    expect(latestQuote([])).toBeUndefined()
  })

  it('finds quotes holding every word, ignoring case and accents', () => {
    expect(ids(searchQuotes(quotes, ''))).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(searchQuotes(quotes, 'HOBBIT'))).toEqual(['a'])
    expect(ids(searchQuotes(quotes, 'live'))).toEqual(['a', 'd'])
    expect(ids(searchQuotes(quotes, 'live dragon'))).toEqual(['d'])
    expect(ids(searchQuotes(quotes, 'aerligt gron'))).toEqual(['b'])
    expect(ids(searchQuotes(quotes, 'ærligt'))).toEqual(['b'])
    expect(ids(searchQuotes(quotes, '“wander,”'))).toEqual(['c'])
    expect(ids(searchQuotes(quotes, 'unicorn'))).toEqual([])
  })

  it('finds quotes by page', () => {
    expect(ids(searchQuotes(quotes, '12'))).toEqual(['d'])
    expect(ids(searchQuotes(quotes, 'p. 120'))).toEqual(['b'])
    expect(ids(searchQuotes(quotes, 'page 1'))).toEqual(['a'])
    expect(ids(searchQuotes(quotes, 'p1'))).toEqual(['a'])
  })

  it('marks where the words are, in the original text', () => {
    const text = 'Det er ærligt talt en grøn skov.'
    const marked = (q: string) => matchRanges(text, q).map(([s, e]) => text.slice(s, e))
    expect(marked('aerligt')).toEqual(['ærligt'])
    expect(marked('gron skov')).toEqual(['grøn', 'skov'])
    // "ae" stands for æ, so the e of it carries the whole letter.
    expect(marked('er')).toEqual(['er', 'ær'])
    expect(matchRanges('Survival is insufficient.', 'suf insuf')).toEqual([[12, 17]])
    expect(matchRanges('Café café', 'cafe')).toEqual([
      [0, 4],
      [5, 9],
    ])
    expect(matchRanges(text, 'p. 12')).toEqual([])
    expect(matchRanges(text, '  ')).toEqual([])
  })
})
