import { HttpClient, HttpError } from '../http'
import { normalizeIsbn } from '../isbn'
import type { BookSource, EditionDetails, ListEditionsOptions, SearchQuery, SearchResult, SourceRef, WorkDetails } from '../types'
import { mapSearchResponse, mapVolume, plainText, subjects, type GbVolume, type GbVolumesResponse } from './mappers'

const BASE = 'https://www.googleapis.com/books/v1'

const DAY = 24 * 60 * 60 * 1000
/** Same freshness as Open Library: searches 24 hours, volumes 30 days. */
const SEARCH_TTL_MS = DAY
const RECORD_TTL_MS = 30 * DAY

/** Result of trying an API key: works, refused by Google (wrong key, Books API not enabled), out of quota, or no answer. */
export type KeyCheck = 'ok' | 'invalid' | 'quota' | 'error'

/** An ISBN Google Books is sure to know (Project Hail Mary), for checking a key. */
const CHECK_ISBN = '9780593135204'

/**
 * Google Books, the fallback catalog for books Open Library lacks (often
 * Danish editions). Google no longer answers keyless requests, so the reader
 * pastes their own API key; until then this source finds nothing and makes
 * no requests. A volume is one edition and also stands in as its own work,
 * since Google Books has no works.
 */
export class GoogleBooksSource implements BookSource {
  readonly id = 'googlebooks' as const
  private readonly http: HttpClient
  private readonly apiKey: () => string | undefined

  constructor(http: HttpClient, apiKey: () => string | undefined) {
    this.http = http
    this.apiKey = apiKey
  }

  /** Whether a key is set, so the source is asked at all. */
  get enabled(): boolean {
    return !!this.apiKey()
  }

  /** Tries a key with one uncached lookup. */
  async checkKey(key: string): Promise<KeyCheck> {
    try {
      const response = await this.http.getJson<GbVolumesResponse>(this.url('/volumes', { q: `isbn:${CHECK_ISBN}` }, key.trim()))
      return response ? 'ok' : 'error'
    } catch (error) {
      if (error instanceof HttpError) return error.status === 429 ? 'quota' : error.status === 400 || error.status === 403 ? 'invalid' : 'error'
      return 'error'
    }
  }

  async search(q: SearchQuery, signal?: AbortSignal): Promise<SearchResult[]> {
    // Subject and popularity searches feed recommendations, which stay on Open Library.
    if (!this.enabled || q.subject || q.popular) return []
    const terms = [
      q.text?.trim(),
      q.title?.trim() && `intitle:${q.title.trim()}`,
      q.author?.trim() && `inauthor:${q.author.trim()}`,
      q.isbn?.trim() && `isbn:${normalizeIsbn(q.isbn)}`,
    ].filter(Boolean)
    if (terms.length === 0) return []
    const response = await this.http.getJson<GbVolumesResponse>(
      this.url('/volumes', { q: terms.join(' '), printType: 'books', maxResults: String(Math.min(q.limit ?? 20, 40)) }),
      { cacheTtlMs: SEARCH_TTL_MS, signal },
    )
    return response ? mapSearchResponse(response) : []
  }

  /** A volume is its own only edition. */
  async listEditions(work: SourceRef, opts: ListEditionsOptions = {}): Promise<EditionDetails[]> {
    if ((opts.offset ?? 0) > 0) return []
    const edition = await this.getEdition(work)
    return edition && (!opts.language || edition.language === opts.language) ? [edition] : []
  }

  async getEdition(edition: SourceRef): Promise<EditionDetails | null> {
    if (!this.enabled) return null
    const volume = await this.fetchVolume(edition.id)
    return volume ? mapVolume(volume) : null
  }

  async lookupIsbn(isbn: string): Promise<EditionDetails | null> {
    if (!this.enabled) return null
    const response = await this.http.getJson<GbVolumesResponse>(this.url('/volumes', { q: `isbn:${normalizeIsbn(isbn)}` }), {
      cacheTtlMs: RECORD_TTL_MS,
    })
    const hit = response?.items?.[0]
    if (!hit) return null
    // The full volume has more (printed page count, larger description); the search hit is enough when it fails.
    const full = await this.fetchVolume(hit.id).catch(() => null)
    return mapVolume(full ?? hit) ?? mapVolume(hit)
  }

  async getWork(work: SourceRef): Promise<WorkDetails | null> {
    if (!this.enabled) return null
    const info = (await this.fetchVolume(work.id))?.volumeInfo
    return info ? { description: plainText(info.description), subjects: subjects(info.categories) } : null
  }

  private fetchVolume(id: string) {
    return this.http.getJson<GbVolume>(this.url(`/volumes/${encodeURIComponent(id)}`), { cacheTtlMs: RECORD_TTL_MS })
  }

  /** The key is a URL parameter, so cached responses are kept per key. */
  private url(path: string, params: Record<string, string> = {}, key = this.apiKey() ?? ''): string {
    return `${BASE}${path}?${new URLSearchParams({ ...params, key })}`
  }
}
