import { HttpClient } from '../http'
import { googleBooksFixtureFetch } from './fixtureFetch'
import { GoogleBooksSource } from './GoogleBooksSource'

function source(fetch: typeof globalThis.fetch = googleBooksFixtureFetch, key: string | null = 'test-key') {
  return new GoogleBooksSource(new HttpClient({ fetch, sleep: async () => {} }), () => key ?? undefined)
}

function recording() {
  const urls: URL[] = []
  const fetch: typeof globalThis.fetch = async (input, init) => {
    urls.push(new URL(String(input)))
    return googleBooksFixtureFetch(input, init)
  }
  return { urls, fetch }
}

describe('GoogleBooksSource (sample responses)', () => {
  it('looks up an ISBN and returns the full volume as an edition', async () => {
    const edition = await source().lookupIsbn('978-87-7591-075-5')
    expect(edition).toEqual({
      edition: { source: 'googlebooks', id: 'kokonDA0001' },
      work: { source: 'googlebooks', id: 'kokonDA0001' },
      title: 'Kokon',
      subtitle: 'Roman',
      authors: [{ ref: { source: 'googlebooks', id: 'Zhang Yueran' }, name: 'Zhang Yueran' }],
      isbn10: ['877591075X'],
      isbn13: ['9788775910755'],
      publishers: [],
      publishDate: '2025-03-14',
      publishYear: 2025,
      pageCount: 398,
      language: 'dan',
      coverUrl: 'https://books.google.com/books/content?id=kokonDA0001&printsec=frontcover&img=1&zoom=1&source=gbs_api',
      subjects: ['Fiction', 'Literary', 'Family Life'],
      description: 'A sample full description.\n\nSecond paragraph & more.',
    })
  })

  it('sends the API key and the ISBN query', async () => {
    const { urls, fetch } = recording()
    await source(fetch).lookupIsbn('9788775910755')
    expect(urls[0]!.origin + urls[0]!.pathname).toBe('https://www.googleapis.com/books/v1/volumes')
    expect(urls[0]!.searchParams.get('q')).toBe('isbn:9788775910755')
    expect(urls.every((u) => u.searchParams.get('key') === 'test-key')).toBe(true)
  })

  it('falls back to the search hit when the full volume cannot be fetched', async () => {
    const fetch: typeof globalThis.fetch = async (input, init) =>
      new URL(String(input)).pathname.startsWith('/books/v1/volumes/') ? new Response('', { status: 503 }) : googleBooksFixtureFetch(input, init)
    const edition = await source(fetch).lookupIsbn('9788775910755')
    expect(edition).toMatchObject({ title: 'Kokon', pageCount: 400, description: 'Sample description from the search response.' })
  })

  it('returns null for an unknown ISBN', async () => {
    expect(await source().lookupIsbn('9780000000002')).toBeNull()
  })

  it('searches books, dropping magazines and untitled volumes', async () => {
    const results = await source().search({ text: 'Kokon' })
    expect(results).toEqual([
      {
        work: { source: 'googlebooks', id: 'kokonDA0001' },
        title: 'Kokon',
        authors: [{ ref: { source: 'googlebooks', id: 'Zhang Yueran' }, name: 'Zhang Yueran' }],
        editionCount: 1,
        medianPageCount: 400,
        coverUrl: 'https://books.google.com/books/content?id=kokonDA0001&printsec=frontcover&img=1&zoom=1&source=gbs_api',
        languages: ['dan'],
      },
    ])
  })

  it('turns title and author fields into intitle: and inauthor: terms', async () => {
    const { urls, fetch } = recording()
    await source(fetch).search({ title: 'Kokon', author: 'Zhang Yueran', limit: 5 })
    expect(urls[0]!.searchParams.get('q')).toBe('intitle:Kokon inauthor:Zhang Yueran')
    expect(urls[0]!.searchParams.get('maxResults')).toBe('5')
    expect(urls[0]!.searchParams.get('printType')).toBe('books')
  })

  it('leaves subject and popularity searches to Open Library', async () => {
    const { urls, fetch } = recording()
    expect(await source(fetch).search({ subject: 'fiction' })).toEqual([])
    expect(await source(fetch).search({ text: 'x', popular: true })).toEqual([])
    expect(urls).toHaveLength(0)
  })

  it('lists a volume as its own only edition', async () => {
    const work = { source: 'googlebooks' as const, id: 'kokonDA0001' }
    expect((await source().listEditions(work)).map((e) => e.edition.id)).toEqual(['kokonDA0001'])
    expect(await source().listEditions(work, { offset: 50 })).toEqual([])
    expect(await source().listEditions(work, { language: 'eng' })).toEqual([])
  })

  it('gets work details from the volume', async () => {
    expect(await source().getWork({ source: 'googlebooks', id: 'kokonDA0001' })).toEqual({
      description: 'A sample full description.\n\nSecond paragraph & more.',
      subjects: ['Fiction', 'Literary', 'Family Life'],
    })
    expect(await source().getEdition({ source: 'googlebooks', id: 'missing' })).toBeNull()
  })

  it('makes no requests and finds nothing without a key', async () => {
    const { urls, fetch } = recording()
    const keyless = source(fetch, null)
    expect(keyless.enabled).toBe(false)
    expect(await keyless.lookupIsbn('9788775910755')).toBeNull()
    expect(await keyless.search({ text: 'Kokon' })).toEqual([])
    expect(await keyless.getEdition({ source: 'googlebooks', id: 'kokonDA0001' })).toBeNull()
    expect(urls).toHaveLength(0)
  })

  it('checks a key with one lookup and tells refusals from quota and outages apart', async () => {
    const answering = (status: number) => source(async () => new Response(status === 200 ? '{"totalItems":1,"items":[]}' : '{}', { status }), null)
    expect(await answering(200).checkKey(' new-key ')).toBe('ok')
    expect(await answering(400).checkKey('bad')).toBe('invalid')
    expect(await answering(403).checkKey('bad')).toBe('invalid')
    expect(await answering(429).checkKey('k')).toBe('quota')
    expect(await answering(500).checkKey('k')).toBe('error')
    const { urls, fetch } = recording()
    await source(fetch, null).checkKey(' new-key ')
    expect(urls[0]!.searchParams.get('key')).toBe('new-key')
  })
})
