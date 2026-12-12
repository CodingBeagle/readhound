import { HttpClient } from './http'
import { googleBooksFixtureFetch } from './googlebooks/fixtureFetch'
import { GoogleBooksSource } from './googlebooks/GoogleBooksSource'
import { fixtureFetch } from './openlibrary/fixtureFetch'
import { OpenLibrarySource } from './openlibrary/OpenLibrarySource'
import { SourceRegistry } from './registry'
import type { BookSource, SearchResult, SourceId } from './types'

function registry() {
  return new SourceRegistry([new OpenLibrarySource(new HttpClient({ fetch: fixtureFetch, sleep: async () => {} }))])
}

function stubSource(id: SourceId, results: SearchResult[]): BookSource {
  return {
    id,
    search: vi.fn(async () => results),
    listEditions: async () => [],
    getEdition: async () => null,
    lookupIsbn: async () => null,
    getWork: async () => null,
  }
}

const result: SearchResult = {
  work: { source: 'manual', id: 'w' },
  title: 'Fallback',
  authors: [],
  editionCount: 1,
  languages: [],
}

describe('SourceRegistry', () => {
  it('runs an ISBN lookup first when the search text is a valid ISBN', async () => {
    const outcome = await registry().search({ text: '9780593135204' })
    expect(outcome).toMatchObject({ kind: 'isbn', source: 'openlibrary', edition: { title: 'Project Hail Mary' } })
  })

  it('returns work results for text searches', async () => {
    const outcome = await registry().search({ text: 'Project Hail Mary' })
    expect(outcome.kind).toBe('results')
    if (outcome.kind === 'results') expect(outcome.results[0]!.title).toBe('Project Hail Mary')
  })

  it('returns none when no source finds anything, so the UI can offer manual entry', async () => {
    expect(await registry().search({ text: 'xqzvwplk nonexistentbook' })).toEqual({ kind: 'none' })
  })

  it('falls through to the next source in priority order', async () => {
    const empty = stubSource('openlibrary', [])
    const fallback = stubSource('manual', [result])
    const outcome = await new SourceRegistry([empty, fallback]).search({ text: 'x' })
    expect(outcome).toEqual({ kind: 'results', source: 'manual', results: [result] })
  })

  it('treats a failing fallback source as finding nothing', async () => {
    const empty = stubSource('openlibrary', [])
    const failing = { ...stubSource('googlebooks', []), search: vi.fn(async () => Promise.reject(new Error('HTTP 429'))), lookupIsbn: async () => Promise.reject(new Error('HTTP 429')) }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const registry = new SourceRegistry([empty, failing])
    expect(await registry.search({ text: 'x' })).toEqual({ kind: 'none' })
    expect(await registry.lookupIsbn('9788775910755')).toBeNull()
    warn.mockRestore()
  })

  it('still throws when the first source fails', async () => {
    const failing = { ...stubSource('openlibrary', []), search: vi.fn(async () => Promise.reject(new Error('offline'))) }
    await expect(new SourceRegistry([failing, stubSource('googlebooks', [result])]).search({ text: 'x' })).rejects.toThrow('offline')
  })

  it('looks an ISBN up on Google Books when Open Library lacks it', async () => {
    const http = () => new HttpClient({ fetch: async (input, init) => (String(input).includes('googleapis') ? googleBooksFixtureFetch : fixtureFetch)(input, init), sleep: async () => {} })
    const registry = new SourceRegistry([new OpenLibrarySource(http()), new GoogleBooksSource(http(), () => 'k')])
    expect(await registry.search({ text: '9788775910755' })).toMatchObject({ kind: 'isbn', source: 'googlebooks', edition: { title: 'Kokon', language: 'dan' } })
    expect(await registry.search({ text: 'Kokon' })).toMatchObject({ kind: 'results', source: 'googlebooks', results: [{ title: 'Kokon' }] })
  })

  it('stops at the first source with matches', async () => {
    const first = stubSource('openlibrary', [result])
    const second = stubSource('manual', [result])
    await new SourceRegistry([first, second]).search({ text: 'x' })
    expect(second.search).not.toHaveBeenCalled()
  })

  it('finds a source by id', () => {
    expect(registry().get('openlibrary')?.id).toBe('openlibrary')
    expect(registry().get('manual')).toBeUndefined()
  })
})
