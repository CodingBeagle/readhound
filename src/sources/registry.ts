import { parseIsbn } from './isbn'
import type { BookSource, EditionDetails, SearchQuery, SearchResult, SourceId } from './types'

export type SearchOutcome =
  | { kind: 'isbn'; source: SourceId; edition: EditionDetails }
  | { kind: 'results'; source: SourceId; results: SearchResult[] }
  | { kind: 'none' }

/**
 * Holds the book sources in priority order. The UI talks only to the
 * registry, never to an adapter directly.
 */
export class SourceRegistry {
  private readonly sources: readonly BookSource[]

  constructor(sources: readonly BookSource[]) {
    this.sources = sources
  }

  get(id: SourceId): BookSource | undefined {
    return this.sources.find((s) => s.id === id)
  }

  /**
   * Free-text search. A valid ISBN-10/13 in the text runs an ISBN lookup
   * first. Otherwise each source is asked in priority order and the first
   * one with matches wins. `none` means the UI should offer manual entry.
   * Errors from the first source are thrown; a fallback source that fails
   * counts as finding nothing, so the reader still gets manual entry.
   */
  async search(query: SearchQuery, signal?: AbortSignal): Promise<SearchOutcome> {
    const isbn = query.isbn ? parseIsbn(query.isbn) : query.text ? parseIsbn(query.text) : null
    if (isbn) {
      const hit = await this.lookupIsbn(isbn)
      if (hit) return { kind: 'isbn', ...hit }
    }
    for (const [i, source] of this.sources.entries()) {
      signal?.throwIfAborted()
      const results = await this.ask(i, () => source.search(query, signal), [])
      signal?.throwIfAborted()
      if (results.length > 0) return { kind: 'results', source: source.id, results }
    }
    return { kind: 'none' }
  }

  /** Asks each source in order and returns the first edition found. */
  async lookupIsbn(isbn: string): Promise<{ source: SourceId; edition: EditionDetails } | null> {
    for (const [i, source] of this.sources.entries()) {
      const edition = await this.ask(i, () => source.lookupIsbn(isbn), null)
      if (edition) return { source: source.id, edition }
    }
    return null
  }

  /** Runs a source call; a fallback source (not the first) that fails gives `none` instead of an error. */
  private async ask<T>(index: number, call: () => Promise<T>, none: T): Promise<T> {
    if (index === 0) return call()
    try {
      return await call()
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      console.warn('Fallback book source failed', error)
      return none
    }
  }
}
