import { HttpClient, type ResponseCache } from './http'
import { GoogleBooksSource } from './googlebooks/GoogleBooksSource'
import { OpenLibrarySource } from './openlibrary/OpenLibrarySource'
import { SourceRegistry } from './registry'
import { WikidataGenreLookup } from './genres/wikidataGenres'
import { SeriesDetector, WikidataSeriesLookup } from './series'

export { SourceRegistry, type SearchOutcome } from './registry'
export { GoogleBooksSource, type KeyCheck } from './googlebooks/GoogleBooksSource'
export { parseIsbn } from './isbn'
export type * from './types'
export { SeriesDetector, WikidataSeriesLookup, type SeriesCandidate } from './series'
export { WikidataGenreLookup } from './genres/wikidataGenres'

/**
 * Open Library asks apps to identify themselves with
 * `User-Agent: Readhound/<version> (<contact email>)`. Browsers can't send a
 * custom User-Agent to Open Library (its CORS rules don't allow the header,
 * so the request would fail), so it is only sent outside the browser, e.g.
 * from tests or a future native (Capacitor) HTTP layer.
 */
function openLibraryUserAgent(): string {
  const contact = import.meta.env.VITE_OPENLIBRARY_CONTACT_EMAIL
  return `Readhound/${__APP_VERSION__}${contact ? ` (${contact})` : ''}`
}

/**
 * Open Library first, then Google Books, which is only asked once the reader
 * has given their own API key (`googleBooksKey` reads it at request time).
 * Manual entry is handled by the UI when nothing is found.
 */
export function createDefaultRegistry(cache?: ResponseCache, googleBooksKey: () => string | undefined = () => undefined): SourceRegistry {
  const inBrowser = typeof window !== 'undefined'
  // Open Library allows 3 requests per second to identified apps and 1 to everyone else.
  const http = inBrowser
    ? new HttpClient({ maxRequestsPerSecond: 1, cache })
    : new HttpClient({ maxRequestsPerSecond: 3, cache, headers: { 'User-Agent': openLibraryUserAgent() } })
  return new SourceRegistry([new OpenLibrarySource(http), new GoogleBooksSource(new HttpClient({ maxRequestsPerSecond: 2, cache }), googleBooksKey)])
}

/**
 * Series detection: Wikidata, with Open Library's edition data as the
 * fallback. Wikidata's query service asks for a gentle pace, so at most
 * two requests a second, cached like Open Library responses.
 */
export function createSeriesDetector(registry: SourceRegistry, cache?: ResponseCache): SeriesDetector {
  const inBrowser = typeof window !== 'undefined'
  const http = new HttpClient({
    maxRequestsPerSecond: 2,
    cache,
    timeoutMs: 20_000,
    ...(!inBrowser && { headers: { 'User-Agent': openLibraryUserAgent() } }),
  })
  return new SeriesDetector({
    wikidata: new WikidataSeriesLookup(http),
    getEdition: async (ref) => (await registry.get(ref.source)?.getEdition(ref)) ?? null,
    listEditions: async (ref) => (await registry.get(ref.source)?.listEditions(ref, { limit: 50 })) ?? [],
  })
}

/** Genre lookup on Wikidata, paced and cached like series detection. */
export function createGenreLookup(cache?: ResponseCache): WikidataGenreLookup {
  const inBrowser = typeof window !== 'undefined'
  return new WikidataGenreLookup(
    new HttpClient({ maxRequestsPerSecond: 2, cache, timeoutMs: 20_000, ...(!inBrowser && { headers: { 'User-Agent': openLibraryUserAgent() } }) }),
  )
}
