/**
 * A fake `fetch` that answers Google Books URLs from sample responses in
 * `__fixtures__` (shaped like the API's documented JSON), so tests never hit
 * the live API. Unknown volumes get a 404, unknown searches no items.
 */
import isbnKokon from './__fixtures__/isbn-9788775910755.json'
import searchEmpty from './__fixtures__/search-empty.json'
import searchKokon from './__fixtures__/search-kokon.json'
import volumeKokon from './__fixtures__/volume-kokonDA0001.json'

const volumes: Record<string, unknown> = {
  '/books/v1/volumes/kokonDA0001': volumeKokon,
}

const searches: Record<string, unknown> = {
  'isbn:9788775910755': isbnKokon,
  kokon: searchKokon,
}

export const googleBooksFixtureFetch: typeof fetch = async (input) => {
  const url = new URL(String(input))
  const body = url.pathname === '/books/v1/volumes' ? (searches[(url.searchParams.get('q') ?? '').toLowerCase()] ?? searchEmpty) : volumes[url.pathname]
  return body === undefined
    ? new Response('Not found', { status: 404 })
    : new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
