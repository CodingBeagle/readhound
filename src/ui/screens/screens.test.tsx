import 'fake-indexeddb/auto'

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import confetti from 'canvas-confetti'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { routes } from '@/app/routes'
import { createServices, ServicesProvider, type Services } from '@/app/services'
import { systemClock, type Clock } from '@/db'
import { createBackup } from '@/db/backup'
import { ReadhoundDB } from '@/db/schema'
import { t } from '@/i18n'
import { dayLabel } from '@/ui/format'
import { HttpClient } from '@/sources/http'
import { googleBooksFixtureFetch } from '@/sources/googlebooks/fixtureFetch'
import { GoogleBooksSource } from '@/sources/googlebooks/GoogleBooksSource'
import { googleBooksKey } from '@/lib/googleBooksKey'
import { fixtureFetch } from '@/sources/openlibrary/fixtureFetch'
import { OpenLibrarySource } from '@/sources/openlibrary/OpenLibrarySource'
import { SourceRegistry } from '@/sources/registry'
import { WikidataGenreLookup } from '@/sources/genres/wikidataGenres'
import sampleGenres from '@/sources/genres/__fixtures__/sparql-genres-sample.json'
import { SeriesDetector, WikidataSeriesLookup } from '@/sources/series'
import wikidataAfdelingQ from '@/sources/series/__fixtures__/sparql-afdeling-q.json'

let services: Services
let demoDbName: string
/** What the fake Wikidata query service answers; empty by default. */
let wikidataAnswer: unknown
const wikidataFetch: typeof fetch = async () => new Response(JSON.stringify(wikidataAnswer), { status: 200 })

/**
 * The real clock moved to noon of the same local day, still ticking. From
 * 00:00 to 06:00 Zico is asleep and cheers nothing, so tests that run then
 * (CI at night, say) would otherwise see a different Home.
 */
function daytimeClock(): Clock {
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  const offset = noon.getTime() - Date.now()
  return { now: () => new Date(Date.now() + offset), timeZone: systemClock.timeZone }
}

beforeEach(async () => {
  vi.mocked(confetti).mockClear()
  const db = new ReadhoundDB(`ui-${crypto.randomUUID()}`)
  await db.open()
  const http = new HttpClient({ fetch: fixtureFetch, sleep: async () => {} })
  demoDbName = `test-demo-${crypto.randomUUID()}`
  try {
    localStorage.clear()
  } catch {
    // ignore
  }
  wikidataAnswer = { results: { bindings: [] } }
  // Google Books is only asked once a key is saved in Profile > Books (localStorage, cleared above).
  const googleHttp = new HttpClient({ fetch: googleBooksFixtureFetch, sleep: async () => {} })
  const sources = new SourceRegistry([new OpenLibrarySource(http), new GoogleBooksSource(googleHttp, googleBooksKey)])
  const seriesDetector = new SeriesDetector({
    wikidata: new WikidataSeriesLookup(new HttpClient({ fetch: wikidataFetch, sleep: async () => {} })),
    getEdition: async (ref) => (await sources.get(ref.source)?.getEdition(ref)) ?? null,
  })
  const genreLookup = new WikidataGenreLookup(new HttpClient({ fetch: wikidataFetch, sleep: async () => {} }))
  services = { ...createServices(db, daytimeClock()), sources, seriesDetector, genreLookup }
})
afterEach(async () => {
  await services.db.delete()
  await new ReadhoundDB(demoDbName).delete()
})

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <ServicesProvider services={services} demoDbName={demoDbName}>
      <RouterProvider router={router} />
    </ServicesProvider>,
  )
  return router
}

async function addManual(title: string, author: string, status: 'to_read' | 'reading' | 'finished' | 'dnf' = 'to_read', pageCount = 300) {
  const { entryId } = await services.library.addManual({ title, authors: [author], pageCount }, { status } as never)
  return entryId
}

describe('search → edition → add', () => {
  it('searches from the top of Library and goes back to the library list', async () => {
    const user = userEvent.setup()
    await addManual('Dune', 'Frank Herbert')
    const router = renderAt('/library')
    expect(await screen.findByText('Dune')).toBeInTheDocument()
    await user.type(screen.getByLabelText(t.screens.search.label), 'froken smilla')
    expect(router.state.location.search).toBe('?find=froken+smilla')
    expect((await screen.findAllByText('Frøken Smillas fornemmelse for sne', {}, { timeout: 3000 }))[0]!.closest('a')).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/library\/work\//),
    )
    expect(screen.queryByText('Dune')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.screens.search.close }))
    expect(await screen.findByText('Dune')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('sends old Search links to Library', async () => {
    const router = renderAt('/search?q=froken%20smilla')
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(router.state.location.search).toBe('?find=froken%20smilla')
    expect(screen.getByLabelText(t.screens.search.label)).toHaveValue('froken smilla')
    await router.navigate('/search/work/OL123W')
    await waitFor(() => expect(router.state.location.pathname).toBe('/library/work/OL123W'))
  })

  it('finds a book, picks a Danish edition and adds it as currently reading', async () => {
    const user = userEvent.setup()
    const router = renderAt('/library')
    await user.type(screen.getByLabelText(t.screens.search.label), 'froken smilla')
    await user.click((await screen.findAllByText('Frøken Smillas fornemmelse for sne', {}, { timeout: 3000 }))[0]!)

    // Danish editions come first because Danish is a preferred language.
    await screen.findByText(t.screens.work.chooseEdition)
    const editions = await screen.findAllByRole('link', { name: /Smilla/ })
    expect(editions[0]).toHaveTextContent('DAN')
    await user.click(editions[0]!)

    await screen.findByRole('heading', { name: t.screens.add.title })
    await user.selectOptions(screen.getByLabelText(t.screens.add.status), 'reading')
    // Owned, with the format of the reader's copy, next to the reading status.
    await user.click(screen.getByRole('checkbox', { name: new RegExp(t.owned.own) }))
    await user.selectOptions(screen.getByLabelText(t.owned.format), 'audiobook')
    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))

    await screen.findByRole('button', { name: t.statusLong.reading, pressed: true })
    expect(router.state.location.pathname).toMatch(/^\/book\//)
    expect(await services.db.entries.count()).toBe(1)
    const [entry] = await services.db.entries.toArray()
    expect(entry).toMatchObject({ status: 'reading', owned: true })
    expect((await services.db.editions.get(entry!.editionId))!.overrides.format).toBe('audiobook')
    expect(screen.getByText(t.owned.badge)).toBeInTheDocument()
    // A new book gets the confetti splash (two corner cannons and a centre pop).
    await waitFor(() => expect(confetti).toHaveBeenCalledTimes(3))
    // …and the beagle trots on from the app shell.
    expect(screen.getByTestId('barking-beagle')).toBeInTheDocument()
  })

  it('offers manual entry when nothing is found', async () => {
    const user = userEvent.setup()
    renderAt('/library')
    await user.type(screen.getByLabelText(t.screens.search.label), 'no such book')
    expect(await screen.findByText(t.screens.search.noResults('no such book'), {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t.screens.search.addManually })).toHaveAttribute('href', '/add/manual?title=no%20such%20book')
  })
})

describe('barcode scanning', () => {
  it('looks up a typed ISBN and goes straight to adding that edition', async () => {
    const user = userEvent.setup()
    const router = renderAt('/library')
    await user.click(screen.getByRole('button', { name: t.scan.open }))
    const dialog = await screen.findByRole('dialog', { name: t.scan.title })
    // jsdom has no camera, so the dialog says so and offers typing and a photo.
    await within(dialog).findByText(t.scan.noCamera)
    expect(within(dialog).getByRole('button', { name: t.scan.photo })).toBeInTheDocument()

    const input = within(dialog).getByLabelText(t.scan.typeLabel)
    await user.type(input, '978-0-593-13520-5')
    await user.click(within(dialog).getByRole('button', { name: t.scan.lookUp }))
    expect(within(dialog).getByText(t.scan.invalid)).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '978-0-593-13520-4')
    await user.click(within(dialog).getByRole('button', { name: t.scan.lookUp }))
    await screen.findByRole('heading', { name: t.screens.add.title })
    expect(screen.getByText('Project Hail Mary')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/add')

    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/book\//))
    const edition = (await services.db.editions.toArray())[0]!
    expect(edition.isbn13).toBe('9780593135204')
  })

  it('opens manual entry with the ISBN and language filled in when Open Library has no match', async () => {
    const user = userEvent.setup()
    const router = renderAt('/add/isbn/9788702173543')
    await screen.findByText(t.scan.notFound('9788702173543'))
    expect(router.state.location.pathname).toBe('/add/manual')
    expect(screen.getByLabelText(t.screens.manual.isbn)).toHaveValue('9788702173543')
    expect(screen.getByLabelText(t.screens.manual.language, { exact: false })).toHaveValue('dan')

    await user.type(screen.getByLabelText(t.screens.manual.bookTitle), 'Kongens Fald')
    await user.type(screen.getByLabelText(t.screens.manual.authors, { exact: false }), 'Johannes V. Jensen')
    await user.click(screen.getAllByRole('button', { name: /Save|Add/ }).at(-1)!)
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/book\//))
    const edition = (await services.db.editions.toArray())[0]!
    expect(edition).toMatchObject({ isbn13: '9788702173543', language: 'dan' })
  })

  it('finds an ISBN Open Library lacks on Google Books once a key is saved, and adds it', async () => {
    const user = userEvent.setup()
    const b = t.screens.profile.bookSources
    const router = renderAt('/profile?tab=books')
    expect(await screen.findByText(b.off)).toBeInTheDocument()
    await user.type(screen.getByLabelText(b.keyLabel), '  my-key  ')
    await user.click(screen.getByRole('button', { name: b.save }))
    expect(await screen.findByText(b.saved)).toBeInTheDocument()
    expect(screen.getByText(b.on)).toBeInTheDocument()
    expect(localStorage.getItem('readhound.googleBooksKey')).toBe('my-key')

    await act(() => router.navigate('/add/isbn/9788775910755'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/add'))
    expect(await screen.findByText('Kokon')).toBeInTheDocument()
    expect(screen.getByText(t.screens.search.fromGoogleBooks)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/book\//))
    expect(await screen.findByRole('link', { name: t.screens.book.googleBooks })).toHaveAttribute('href', 'https://books.google.com/books?id=kokonDA0001')
    const edition = (await services.db.editions.toArray())[0]!
    expect(edition).toMatchObject({ sourceRef: { source: 'googlebooks', id: 'kokonDA0001' }, isbn13: '9788775910755', language: 'dan', pageCount: 398 })
  })

  it('searches Google Books when Open Library finds nothing, and picks the volume as the edition', async () => {
    localStorage.setItem('readhound.googleBooksKey', 'my-key')
    const user = userEvent.setup()
    const router = renderAt('/library')
    await user.type(screen.getByLabelText(t.screens.search.label), 'Kokon')
    expect(await screen.findByText(t.screens.search.fromGoogleBooks, {}, { timeout: 3000 })).toBeInTheDocument()
    await user.click(screen.getByText('Kokon'))
    await waitFor(() => expect(router.state.location.search).toBe('?source=googlebooks'))
    const editions = await screen.findAllByRole('link', { name: /Kokon/ })
    expect(editions[0]).toHaveTextContent('DAN')
    await user.click(editions[0]!)
    await waitFor(() => expect(router.state.location.pathname).toBe('/add'))
  })

  it('refuses a key Google rejects and keeps Google Books off', async () => {
    const google = services.sources.get('googlebooks') as GoogleBooksSource
    vi.spyOn(google, 'checkKey').mockResolvedValue('invalid')
    const user = userEvent.setup()
    const b = t.screens.profile.bookSources
    renderAt('/profile?tab=books')
    await user.type(await screen.findByLabelText(b.keyLabel), 'wrong')
    await user.click(screen.getByRole('button', { name: b.save }))
    expect(await screen.findByText(b.invalid)).toBeInTheDocument()
    expect(screen.getByText(b.off)).toBeInTheDocument()
    expect(localStorage.getItem('readhound.googleBooksKey')).toBeNull()
  })

  it('closes the scanner with Escape', async () => {
    const user = userEvent.setup()
    renderAt('/library')
    await user.click(screen.getByRole('button', { name: t.scan.open }))
    await screen.findByRole('dialog', { name: t.scan.title })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('manual entry', () => {
  it('requires a title and author and rejects a bad ISBN', async () => {
    const user = userEvent.setup()
    const router = renderAt('/add/manual?title=Min%20bog')
    expect(screen.getByLabelText(t.screens.manual.bookTitle)).toHaveValue('Min bog')
    await user.type(screen.getByLabelText(t.screens.manual.isbn), '1234567890')
    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))
    expect(await screen.findByText(t.screens.manual.authorRequired)).toBeInTheDocument()
    expect(screen.getByText(t.screens.manual.invalidIsbn)).toBeInTheDocument()

    await user.type(screen.getByLabelText(t.screens.manual.authors), 'Ada Testesen')
    await user.clear(screen.getByLabelText(t.screens.manual.isbn))
    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))
    await screen.findByRole('button', { name: t.statusLong.to_read, pressed: true })
    expect(router.state.location.pathname).toMatch(/^\/book\//)
    await waitFor(() => expect(confetti).toHaveBeenCalledTimes(3))
  })
})

describe('library', () => {
  it('filters by status chip and by text, folding Danish letters', async () => {
    await addManual('Frøken Smillas fornemmelse for sne', 'Peter Høeg', 'reading')
    await addManual('Project Hail Mary', 'Andy Weir', 'to_read')
    const user = userEvent.setup()
    renderAt('/library')
    expect(await screen.findByText(t.screens.library.count(2))).toBeInTheDocument()

    const chips = screen.getByRole('group', { name: t.screens.book.statusLabel })
    await user.click(within(chips).getByRole('button', { name: new RegExp(t.status.to_read) }))
    expect(await screen.findByText(t.screens.library.count(1))).toBeInTheDocument()
    expect(screen.getByText('Project Hail Mary')).toBeInTheDocument()

    await user.click(within(chips).getByRole('button', { name: new RegExp(t.screens.library.all) }))
    await user.type(screen.getByLabelText(t.screens.library.filter), 'hoeg')
    expect(await screen.findByText(t.screens.library.count(1))).toBeInTheDocument()
    expect(screen.getByText('Frøken Smillas fornemmelse for sne')).toBeInTheDocument()
  })
})

describe('owned books', () => {
  it('marks a book as owned on its page, whatever its status, with the format of the copy', async () => {
    const entryId = await addManual('Kongens fald', 'Johannes V. Jensen', 'finished')
    const user = userEvent.setup()
    renderAt(`/book/${entryId}`)
    const own = await screen.findByRole('checkbox', { name: new RegExp(t.owned.own) })
    expect(own).not.toBeChecked()
    await user.click(own)
    await waitFor(async () => expect((await services.db.entries.get(entryId))!.owned).toBe(true))
    expect(await screen.findByText(t.owned.badge)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.statusLong.finished, pressed: true })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t.owned.format), 'hardcover')
    await waitFor(async () => {
      const entry = await services.db.entries.get(entryId)
      expect((await services.db.editions.get(entry!.editionId))!.overrides.format).toBe('hardcover')
    })
  })

  it('filters the library to owned books, and with To read to the ones owned but not read', async () => {
    const mine = await addManual('Project Hail Mary', 'Andy Weir', 'to_read')
    const read = await addManual('The Martian', 'Andy Weir', 'finished')
    await addManual('Artemis', 'Andy Weir', 'to_read') // borrowed
    await services.library.setOwned(mine, true)
    await services.library.setOwned(read, true)
    const user = userEvent.setup()
    const router = renderAt('/library')
    expect(await screen.findByText(t.screens.library.count(3))).toBeInTheDocument()
    const chips = screen.getByRole('group', { name: t.screens.book.statusLabel })
    await user.click(within(chips).getByRole('button', { name: t.owned.filter }))
    expect(await screen.findByText(t.screens.library.count(2))).toBeInTheDocument()
    expect(router.state.location.search).toContain('owned=1')
    await user.click(within(chips).getByRole('button', { name: new RegExp(t.status.to_read) }))
    expect(await screen.findByText(t.screens.library.count(1))).toBeInTheDocument()
    expect(screen.getByText('Project Hail Mary')).toBeInTheDocument()
  })
})

describe('cover photos', () => {
  const photo = { dataUrl: 'data:image/jpeg;base64,/9j/AAAA', width: 600, height: 900 }

  it('offers a cover photo for a book without a cover, and shows a stored one until it is removed', async () => {
    const entryId = await addManual('Kongens fald', 'Johannes V. Jensen')
    const user = userEvent.setup()
    renderAt(`/book/${entryId}`)
    await user.click(await screen.findByRole('button', { name: t.covers.add }))
    expect(screen.getByLabelText(t.covers.takePhotoLabel)).toHaveAttribute('capture', 'environment')
    expect(screen.getByLabelText(t.covers.chooseImageLabel)).toHaveAttribute('accept', 'image/*')
    expect(screen.queryByRole('button', { name: t.covers.remove })).not.toBeInTheDocument()

    await act(() => services.library.setCoverPhoto(entryId, photo))
    await waitFor(() => expect(document.querySelector(`header img[src="${photo.dataUrl}"]`)).not.toBeNull())
    await user.click(screen.getByRole('button', { name: t.covers.remove }))
    await waitFor(() => expect(document.querySelector('header img')).toBeNull())
    expect(screen.getByLabelText(`${t.common.noCover}: Kongens fald`)).toBeInTheDocument()
    expect(await services.db.covers.count()).toBe(0)
  })

  it('shows the stored photo in the library too', async () => {
    const entryId = await addManual('Kongens fald', 'Johannes V. Jensen')
    await services.library.setCoverPhoto(entryId, photo)
    renderAt('/library')
    await waitFor(() => expect(document.querySelector(`img[src="${photo.dataUrl}"]`)).not.toBeNull())
  })
})

describe('book screen', () => {
  it('logs a page and offers to finish at the last page', async () => {
    const id = await addManual('Kort bog', 'A. Forfatter', 'reading', 100)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    const input = await screen.findByLabelText(t.screens.log.label)
    await user.type(input, '40')
    await user.click(screen.getByRole('button', { name: t.screens.log.submit }))
    // The first log asks whether the pages were read just now.
    await user.click(await screen.findByRole('button', { name: t.screens.log.startCheck.now }))
    expect(await screen.findByText(t.screens.log.logged(40))).toBeInTheDocument()

    await user.type(input, '100%')
    await user.click(screen.getByRole('button', { name: t.screens.log.submit }))
    await user.click(await screen.findByRole('button', { name: t.screens.log.markFinished }))
    await screen.findByRole('button', { name: t.statusLong.finished, pressed: true })
  })

  it('saves the place without counting pages read before the book was added', async () => {
    const id = await addManual('Halvvejs', 'D. Forfatter', 'reading', 300)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    const input = await screen.findByLabelText(t.screens.log.label)
    await user.type(input, '150')
    await user.click(screen.getByRole('button', { name: t.screens.log.submit }))
    expect(await screen.findByText(t.screens.log.startCheck.question(150))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.screens.log.startCheck.before }))
    expect(await screen.findByText(t.screens.log.startCheck.placeSaved(150))).toBeInTheDocument()
    expect(await services.db.sessions.count()).toBe(0)

    // Later logs count only the new pages, without asking again.
    await user.type(input, '180')
    await user.click(screen.getByRole('button', { name: t.screens.log.submit }))
    expect(await screen.findByText(t.screens.log.logged(30))).toBeInTheDocument()
  })

  it('splits a first log into pages read before and pages read now', async () => {
    const id = await addManual('Blandet', 'E. Forfatter', 'reading', 300)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    const input = await screen.findByLabelText(t.screens.log.label)
    await user.type(input, '150')
    await user.click(screen.getByRole('button', { name: t.screens.log.submit }))
    await user.click(await screen.findByRole('button', { name: t.screens.log.startCheck.mixed }))
    await user.type(screen.getByLabelText(t.screens.log.startCheck.mixedLabel), '120')
    await user.click(screen.getByRole('button', { name: t.screens.log.startCheck.mixedSubmit }))
    expect(await screen.findByText(t.screens.log.logged(30))).toBeInTheDocument()
    const [read] = await services.db.reads.where('entryId').equals(id).toArray()
    expect(read?.startPage).toBe(120)
  })

  it('asks for the stop page when marking DNF', async () => {
    const id = await addManual('Svær bog', 'B. Forfatter', 'reading', 200)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    await user.click(await screen.findByRole('button', { name: t.statusLong.dnf }))
    const stopAt = screen.getByLabelText(t.screens.book.stoppedAt)
    await user.type(stopAt, '50')
    await user.click(within(stopAt.closest('form')!).getByRole('button', { name: t.common.save }))
    await screen.findByRole('button', { name: t.statusLong.dnf, pressed: true })
    const entry = await services.db.entries.get(id)
    expect(entry?.status).toBe('dnf')
  })

  it('explains that a book with sessions goes to DNF, not back to To read', async () => {
    const id = await addManual('Halvlæst', 'C. Forfatter', 'reading', 200)
    await services.library.logPage(id, 30)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    await user.click(await screen.findByRole('button', { name: t.statusLong.to_read }))
    expect(await screen.findByText(t.screens.book.markDnfInstead)).toBeInTheDocument()
  })
})

describe('profile: lists, categories and notes', () => {
  it('creates a list and a genre, assigns them on the book page, and filters the library', async () => {
    const id = await addManual('Kvinden i buret', 'Jussi Adler-Olsen', 'reading', 400)
    await addManual('Project Hail Mary', 'Andy Weir')
    const user = userEvent.setup()
    const router = renderAt('/profile?tab=books')

    await user.type(await screen.findByLabelText(t.screens.profile.lists.name), 'Summer holiday')
    await user.click(screen.getByRole('button', { name: t.screens.profile.lists.add }))
    expect(await screen.findByText('Summer holiday')).toBeInTheDocument()

    await user.type(screen.getByLabelText(t.screens.profile.categories.name), 'Krimi')
    await user.selectOptions(screen.getByLabelText(t.screens.profile.categories.fiction), 'fiction')
    await user.click(screen.getByRole('button', { name: t.screens.profile.categories.add }))
    expect(await screen.findByText('Genre · Fiction')).toBeInTheDocument()

    await act(() => router.navigate(`/book/${id}`))
    const lists = await screen.findByRole('group', { name: t.screens.book.lists })
    await user.click(within(lists).getByRole('button', { name: 'Summer holiday' }))
    const cats = screen.getByRole('group', { name: t.screens.book.categories })
    await user.click(within(cats).getByRole('button', { name: 'Krimi' }))
    await within(cats).findByRole('button', { name: 'Krimi', pressed: true })

    await act(() => router.navigate('/library'))
    expect(await screen.findByText(t.screens.library.count(2))).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(t.screens.library.listFilter), 'Summer holiday')
    expect(await screen.findByText(t.screens.library.count(1))).toBeInTheDocument()
    expect(screen.getByText('Kvinden i buret')).toBeInTheDocument()
  })

  it('adds a quote with a page on the book page', async () => {
    const id = await addManual('Det', 'Inger Christensen', 'reading', 240)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    await user.type(await screen.findByLabelText(t.screens.book.noteText), 'En linje jeg vil huske')
    await user.selectOptions(screen.getByLabelText(t.screens.book.noteKind), 'quote')
    await user.type(screen.getByLabelText(t.screens.book.notePage), '12')
    await user.click(screen.getByRole('button', { name: t.screens.book.addNote }))
    // Quotes go to the quote library; the book page peeks at the latest one.
    expect(await screen.findByText(t.quoteLibrary.savedHere, { exact: false })).toBeInTheDocument()
    const card = await screen.findByRole('link', { name: t.quoteLibrary.open(1) })
    await waitFor(() => expect(card).toHaveTextContent('En linje jeg vil huske'))
    expect(card).toHaveAttribute('href', `/book/${id}/quotes`)
    expect(screen.getByText(t.screens.book.noNotes)).toBeInTheDocument()
  })

  it('keeps plain notes on the book page, away from the quote library', async () => {
    const id = await addManual('Det', 'Inger Christensen', 'reading', 240)
    const user = userEvent.setup()
    renderAt(`/book/${id}`)
    expect(await screen.findByRole('link', { name: t.quoteLibrary.open(0) })).toHaveTextContent(t.quoteLibrary.emptyPeek)
    await user.type(screen.getByLabelText(t.screens.book.noteText), 'Lån den til Mette')
    await user.type(screen.getByLabelText(t.screens.book.notePage), '3')
    await user.click(screen.getByRole('button', { name: t.screens.book.addNote }))
    expect(await screen.findByText('Lån den til Mette')).toBeInTheDocument()
    expect(screen.getByText('p. 3')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t.quoteLibrary.open(0) })).toBeInTheDocument()
  })

  it('saves a reading goal', async () => {
    const user = userEvent.setup()
    renderAt('/profile')
    const year = new Date().getFullYear()
    await user.type(await screen.findByLabelText(t.screens.profile.goal.books), '24')
    await user.click(within(screen.getByRole('heading', { name: t.screens.profile.goal.title(year) }).closest('section')!).getByRole('button', { name: t.common.save }))
    // Saving a goal re-runs the goal pace and achievements over the whole library, so allow more than the
    // default second for the write and the confirmation on a busy test runner. The form re-mounts once the
    // saved goal reads back, which can swap the status line for a new one between finding it and checking
    // it, so query afresh inside waitFor rather than holding on to the first element found.
    await waitFor(() => expect(screen.getByText(t.screens.profile.goal.saved)).toBeInTheDocument(), { timeout: 4000 })
    expect(await services.db.goals.get(year)).toEqual({ year, targetBooks: 24 })
  })
})

describe('quote library', () => {
  async function seedQuotes() {
    const id = await addManual('Klit', 'Anna Sørensen', 'reading', 300)
    const ids = {
      tide: await services.collections.addNote(id, { kind: 'quote', text: 'Havet tager altid det, det vil have.', page: 40 }),
      honest: await services.collections.addNote(id, { kind: 'quote', text: 'Ærlighed varer længst, sagde hun.', page: 12 }),
      wind: await services.collections.addNote(id, { kind: 'quote', text: 'The wind remembers every dune.' }),
    }
    await services.collections.addNote(id, { kind: 'note', text: 'Lent from the library' })
    // Saved on three different days, the wind quote last.
    await services.db.notes.update(ids.honest, { createdAt: '2026-02-01T20:00:00.000Z' })
    await services.db.notes.update(ids.tide, { createdAt: '2026-02-02T20:00:00.000Z' })
    await services.db.notes.update(ids.wind, { createdAt: '2026-02-03T20:00:00.000Z' })
    return { id, ids }
  }
  const shownQuotes = () => screen.getAllByTestId('library-quote').map((li) => li.querySelector('blockquote')!.textContent)

  it('lists the book’s quotes in book order or newest first, without its notes', async () => {
    const { id } = await seedQuotes()
    const user = userEvent.setup()
    renderAt(`/book/${id}/quotes`)
    expect(await screen.findByRole('heading', { name: 'Klit' })).toBeInTheDocument()
    expect(screen.getByTestId('quote-count')).toHaveTextContent('3 quotes')
    expect(shownQuotes()).toEqual(['Ærlighed varer længst, sagde hun.', 'Havet tager altid det, det vil have.', 'The wind remembers every dune.'])
    expect(screen.queryByText('Lent from the library')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('library-quote')[0]).toHaveTextContent('Page 12')
    await user.click(screen.getByRole('button', { name: t.quoteLibrary.orders.newest }))
    expect(shownQuotes()[0]).toBe('The wind remembers every dune.')
  })

  it('searches the quotes, accents and case aside, and marks the words found', async () => {
    const { id } = await seedQuotes()
    const user = userEvent.setup()
    renderAt(`/book/${id}/quotes`)
    await user.type(await screen.findByRole('searchbox', { name: t.quoteLibrary.search }), 'aerlighed')
    expect(shownQuotes()).toEqual(['Ærlighed varer længst, sagde hun.'])
    expect(screen.getByTestId('quote-count')).toHaveTextContent('1 of 3 quotes')
    expect(screen.getByText('Ærlighed', { selector: 'mark' })).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'p. 40')
    expect(shownQuotes()).toEqual(['Havet tager altid det, det vil have.'])
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'unicorn')
    expect(screen.getByText(t.quoteLibrary.noMatch('unicorn'))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.quoteLibrary.clearSearch }))
    expect(shownQuotes()).toHaveLength(3)
  })

  it('types, edits and deletes quotes', async () => {
    const { id } = await seedQuotes()
    const user = userEvent.setup()
    renderAt(`/book/${id}/quotes`)
    await user.click(await screen.findByRole('button', { name: t.quoteLibrary.typeQuote }))
    await user.type(screen.getByLabelText(t.pageQuotes.text), 'Sandet husker alt.')
    await user.type(screen.getByLabelText(t.screens.book.notePage), '2')
    await user.click(screen.getByRole('button', { name: t.pageQuotes.save }))
    await waitFor(() => expect(shownQuotes()[0]).toBe('Sandet husker alt.'))
    expect(screen.getAllByTestId('library-quote')[0]).toHaveTextContent('Page 2')
    expect(await services.db.notes.where('entryId').equals(id).filter((n) => n.text === 'Sandet husker alt.').first()).toMatchObject({ kind: 'quote', page: 2 })

    const first = () => screen.getAllByTestId('library-quote')[0]!
    await user.click(within(first()).getByRole('button', { name: t.quoteLibrary.edit }))
    const text = within(first()).getByLabelText(t.pageQuotes.text)
    await user.clear(text)
    await user.type(text, 'Sandet husker næsten alt.')
    await user.click(within(first()).getByRole('button', { name: t.common.save }))
    await waitFor(() => expect(shownQuotes()[0]).toBe('Sandet husker næsten alt.'))

    await user.click(within(first()).getByRole('button', { name: t.quoteLibrary.delete }))
    await user.click(within(first()).getByRole('button', { name: t.quoteLibrary.keep }))
    expect(shownQuotes()).toHaveLength(4)
    await user.click(within(first()).getByRole('button', { name: t.quoteLibrary.delete }))
    await user.click(within(first()).getByRole('button', { name: t.common.delete }))
    await waitFor(() => expect(shownQuotes()).toHaveLength(3))
    expect(screen.getByText(t.quoteLibrary.deleted)).toBeInTheDocument()
  })

  it('lights up the quote it was opened on', async () => {
    const { id, ids } = await seedQuotes()
    renderAt(`/book/${id}/quotes?quote=${ids.wind}`)
    await screen.findByRole('heading', { name: 'Klit' })
    const focused = screen.getAllByTestId('library-quote').filter((li) => li.hasAttribute('data-focused'))
    expect(focused.map((li) => li.textContent)).toEqual([expect.stringContaining('The wind remembers')])
  })

  it('says how to add quotes when there are none', async () => {
    const id = await addManual('Tom', 'Nobody')
    renderAt(`/book/${id}/quotes`)
    expect(await screen.findByText(t.quoteLibrary.empty)).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

describe('backup', () => {
  it('imports a backup file after confirming, replacing the library', async () => {
    await addManual('Old book', 'Someone')
    const backup = await createBackup(services.db, services.clock, 'test')
    await services.library.addManual({ title: 'Added after backup', authors: ['X'] })
    const user = userEvent.setup()
    renderAt('/profile?tab=data')
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' })
    await user.upload(await screen.findByLabelText(t.screens.profile.backup.importJson, { selector: 'input' }), file)
    expect(await screen.findByText(/This backup has 1 books/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.screens.profile.backup.importConfirm }))
    expect(await screen.findByText(t.screens.profile.backup.imported)).toBeInTheDocument()
    expect((await services.db.editions.toArray()).map((e) => e.title)).toEqual(['Old book'])
  })

  it('explains why a file is rejected', async () => {
    const user = userEvent.setup()
    renderAt('/profile?tab=data')
    const file = new File(['{"hello":1}'], 'other.json', { type: 'application/json' })
    await user.upload(await screen.findByLabelText(t.screens.profile.backup.importJson, { selector: 'input' }), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('not a Readhound backup')
  })
})

describe('demo mode', () => {
  it('switches to sample data without touching the real library, and back', async () => {
    await addManual('My real book', 'Me')
    const user = userEvent.setup()
    renderAt('/demo')
    await user.click(await screen.findByRole('button', { name: t.demo.enter }))
    expect(await screen.findByText(t.demo.banner, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: t.screens.home.title })).toBeInTheDocument()
    expect(screen.queryByText('My real book')).not.toBeInTheDocument()
    expect(await services.db.entries.count()).toBe(1)

    await user.click(screen.getByRole('link', { name: t.tabs.library }))
    expect(await screen.findByText(/^\d\d books$/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: t.demo.leave }))
    expect(screen.queryByText(t.demo.banner)).not.toBeInTheDocument()
    expect(await screen.findByText('My real book')).toBeInTheDocument()
  })
})

describe('stats', () => {
  it('suggests demo mode when there is nothing to show', async () => {
    renderAt('/stats')
    expect(await screen.findByText(t.screens.stats.empty, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t.demo.title })).toHaveAttribute('href', '/demo')
  })

  it('shows every stat section for the demo library, with tables behind the charts', async () => {
    const user = userEvent.setup()
    const router = renderAt('/demo')
    await user.click(await screen.findByRole('button', { name: t.demo.enter }))
    await screen.findByText(t.demo.banner, {}, { timeout: 5000 })
    await act(() => router.navigate('/stats?period=all'))
    expect(await screen.findByText(t.screens.stats.booksPerMonth, {}, { timeout: 5000 })).toBeInTheDocument()
    for (const title of Object.values(t.screens.stats.sections)) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    for (const title of [t.screens.stats.heatmap, t.screens.stats.genres, t.screens.stats.topAuthors, t.screens.stats.whereIStop, t.screens.stats.ownedShelf])
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getAllByText(t.screens.stats.showTable).length).toBeGreaterThan(10)
    expect((await screen.findAllByText(t.achievements.open, {}, { timeout: 5000 })).length).toBeGreaterThan(0)
    const rereadCard = screen.getByRole('heading', { name: t.screens.stats.rereads }).closest('section')!
    expect(within(rereadCard).getByText('The Hobbit')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(t.screens.stats.period), 'custom')
    expect(router.state.location.search).toContain('period=custom')
    expect(screen.getByLabelText(t.screens.stats.from)).toBeInTheDocument()
  })
})

describe("Zico's Wrapped", () => {
  const w = t.wrapped
  async function enterDemo() {
    const user = userEvent.setup()
    const router = renderAt('/demo')
    await user.click(await screen.findByRole('button', { name: t.demo.enter }))
    await screen.findByText(t.demo.banner, {}, { timeout: 5000 })
    return { user, router }
  }

  it('steps through the story of a demo year with buttons and arrow keys, hosted by Zico', async () => {
    const { user, router } = await enterDemo()
    const year = Number(services.clock.now().getFullYear()) - 1
    await act(() => router.navigate(`/stats/year/${year}`))
    const dialog = await screen.findByRole('dialog', { name: w.title(year) }, { timeout: 5000 })
    expect(dialog).toHaveAttribute('data-slide', 'intro')
    expect(within(dialog).getByText(w.intro.title(year))).toBeInTheDocument()
    expect(within(dialog).getByTestId('wrapped-zico-line').textContent).not.toBe('')

    await user.click(within(dialog).getByRole('button', { name: t.review.next }))
    expect(dialog).toHaveAttribute('data-slide', 'books')
    expect(await within(dialog).findByText(w.books.kicker)).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    expect(dialog).toHaveAttribute('data-slide', 'pages')
    await user.keyboard('{ArrowLeft}')
    expect(dialog).toHaveAttribute('data-slide', 'books')

    const seen: string[] = []
    for (let i = 0; i < 20 && within(dialog).queryByRole('button', { name: t.review.next }); i++) {
      await user.click(within(dialog).getByRole('button', { name: t.review.next }))
      seen.push(dialog.getAttribute('data-slide')!)
    }
    // A full sample year has every kind of slide that comes from reading.
    expect(seen).toEqual(expect.arrayContaining(['months', 'readerType', 'genre', 'author', 'outro']))
    expect(await within(dialog).findByRole('button', { name: w.share })).toBeInTheDocument()

    await user.click(await within(dialog).findByRole('button', { name: w.replay }))
    expect(dialog).toHaveAttribute('data-slide', 'intro')

    await user.keyboard('{Escape}')
    expect(router.state.location.pathname).toBe('/stats')
  })

  it('invites the reader on Home in December, and only then', async () => {
    const at = (iso: string): Clock => ({ now: () => new Date(iso), timeZone: systemClock.timeZone })
    services = { ...services, clock: at('2026-12-10T12:00:00') }
    const { router } = await enterDemo()
    await act(() => router.navigate('/'))
    const card = await screen.findByTestId('wrapped-card', {}, { timeout: 5000 })
    expect(card).toHaveAttribute('href', '/stats/year/2026')
    expect(within(card).getByText(w.homeTitle(2026))).toBeInTheDocument()
  })

  it('stays away from Home outside December', async () => {
    services = { ...services, clock: { now: () => new Date('2026-11-10T12:00:00'), timeZone: systemClock.timeZone } }
    const { router } = await enterDemo()
    await act(() => router.navigate('/'))
    await screen.findByTestId('beagle-buddy', {}, { timeout: 5000 })
    expect(screen.queryByTestId('wrapped-card')).toBeNull()
  })
})

describe('series', () => {
  it('adds a book to a new series with a number, then renumbers it', async () => {
    const user = userEvent.setup()
    const entryId = await addManual('Kvinden i buret', 'Jussi Adler-Olsen')
    renderAt(`/book/${entryId}`)
    await user.click(await screen.findByRole('button', { name: t.series.add }))
    await user.type(await screen.findByLabelText(t.series.newName), 'Afdeling Q')
    await user.type(screen.getByLabelText(t.series.position), '1')
    await user.click(screen.getByRole('button', { name: t.common.save }))
    expect(await screen.findByRole('link', { name: 'Afdeling Q #1' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `${t.series.edit} Afdeling Q` }))
    const position = await screen.findByLabelText(t.series.position)
    await user.clear(position)
    await user.type(position, 'x')
    await user.click(screen.getByRole('button', { name: t.common.save }))
    expect(await screen.findByText(t.series.invalidPosition)).toBeInTheDocument()
    await user.clear(position)
    await user.type(position, '1,5')
    await user.click(screen.getByRole('button', { name: t.common.save }))
    expect(await screen.findByRole('link', { name: 'Afdeling Q #1.5' })).toBeInTheDocument()
  })

  it('suggests the series Wikidata knows for a book from Open Library', async () => {
    wikidataAnswer = wikidataAfdelingQ
    const user = userEvent.setup()
    const edition = (await services.sources.lookupIsbn('9780593135204'))!.edition
    const { entryId } = await services.library.addFromSource({ edition })
    renderAt(`/book/${entryId}`)
    const suggestion = await screen.findByRole('region', { name: t.series.suggestion }, { timeout: 3000 })
    expect(within(suggestion).getByText('Afdeling Q, book 1')).toBeInTheDocument()
    await user.click(within(suggestion).getByRole('button', { name: t.series.accept }))
    expect(await screen.findByRole('link', { name: 'Afdeling Q #1' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: t.series.suggestion })).not.toBeInTheDocument()
    expect(await services.db.seriesMembers.count()).toBe(3)
  })
})

describe('series screens', () => {
  async function seedSeries() {
    const one = await addManual('Kvinden i buret', 'Jussi Adler-Olsen', 'finished')
    const two = await addManual('Fasandræberne', 'Jussi Adler-Olsen', 'to_read')
    const workOf = async (entryId: string) => (await services.db.editions.get((await services.db.entries.get(entryId))!.editionId))!.workId
    const q = await services.series.createSeries({ name: 'Afdeling Q', totalBooks: 4 })
    await services.series.setWorkSeries(await workOf(one), q, { position: 1 })
    await services.series.setWorkSeries(await workOf(two), q, { position: 2 })
    await services.series.addMissingMember(q, { title: 'Flaskepost fra P', position: 3, authorName: 'Jussi Adler-Olsen' })
    return { q, one, two }
  }

  it('lists series with progress from the library, and opens one in order', async () => {
    const user = userEvent.setup()
    await seedSeries()
    await addManual('Dune', 'Frank Herbert')
    const router = renderAt('/library')
    await user.click(await screen.findByRole('link', { name: t.series.libraryLink }))
    const card = await screen.findByRole('link', { name: /Afdeling Q/ })
    expect(within(card).getByText(t.series.progress(1, 4))).toBeInTheDocument()
    expect(within(card).getByText(t.series.owned(2, 4))).toBeInTheDocument()
    await user.click(card)
    expect(router.state.location.pathname).toMatch(/^\/series\//)
    await screen.findByRole('heading', { name: 'Afdeling Q' })
    const titles = screen.getAllByText(/^(Kvinden i buret|Fasandræberne|Flaskepost fra P)$/).map((e) => e.textContent)
    expect(titles).toEqual(['Kvinden i buret', 'Fasandræberne', 'Flaskepost fra P'])
    const missing = screen.getByRole('link', { name: `${t.series.findMissing}: Flaskepost fra P` })
    expect(missing).toHaveAttribute('href', '/library?find=Flaskepost%20fra%20P%20Jussi%20Adler-Olsen')
  })

  it('filters the library by series', async () => {
    const user = userEvent.setup()
    await seedSeries()
    await addManual('Dune', 'Frank Herbert')
    renderAt('/library')
    await screen.findByText('Dune')
    await user.selectOptions(await screen.findByLabelText(t.series.filter), 'Afdeling Q')
    expect(await screen.findByText(t.screens.library.count(2))).toBeInTheDocument()
    expect(screen.queryByText('Dune')).not.toBeInTheDocument()
  })

  it('shows the next book in the series on Home with one tap to start it', async () => {
    const user = userEvent.setup()
    const { two } = await seedSeries()
    renderAt('/')
    const start = await screen.findByRole('button', { name: `${t.series.startNext}: Fasandræberne` })
    expect(screen.getByText(t.series.nextLine('Afdeling Q', '2'))).toBeInTheDocument()
    await user.click(start)
    await screen.findByRole('link', { name: /Fasandræberne/ })
    expect((await services.db.entries.get(two))!.status).toBe('reading')
  })

  it('edits the series name and total, and deletes it without touching the books', async () => {
    const user = userEvent.setup()
    const { q } = await seedSeries()
    const router = renderAt(`/series/${q}`)
    await user.click(await screen.findByRole('button', { name: t.series.rename }))
    const name = screen.getByLabelText(t.series.newName)
    await user.clear(name)
    await user.type(name, 'Department Q')
    const total = screen.getByLabelText(t.series.totalBooks)
    await user.clear(total)
    await user.type(total, '10')
    await user.click(screen.getByRole('button', { name: t.common.save }))
    expect(await screen.findByRole('heading', { name: 'Department Q' })).toBeInTheDocument()
    expect(screen.getByText(t.series.progress(1, 10))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: t.series.deleteSeries }))
    await user.click(screen.getByRole('button', { name: t.common.delete }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/series'))
    expect(await services.db.series.count()).toBe(0)
    expect(await services.db.entries.count()).toBe(2)
  })
})

describe('recommendations', () => {
  it('suggests more by a loved author, adds one to To read and dismisses another', async () => {
    const user = userEvent.setup()
    const entryId = await addManual('Project Hail Mary', 'Andy Weir', 'finished')
    await services.library.setRating(entryId, 5)
    renderAt('/for-you')

    expect(await screen.findByText(t.recommendations.tasteTitle)).toBeInTheDocument()
    const martian = (await screen.findAllByText('The Martian', {}, { timeout: 5000 }))[0]!.closest('li')!
    expect(within(martian).getByText(t.recommendations.because.author('Andy Weir', 'Project Hail Mary'))).toBeInTheDocument()
    expect(screen.queryByText('Project Hail Mary', { selector: 'a' })).not.toBeInTheDocument()

    await user.click(within(martian).getByRole('button', { name: `${t.recommendations.addToRead}: The Martian` }))
    expect(await screen.findByText(t.recommendations.added('The Martian'))).toBeInTheDocument()
    const added = await services.db.entries.where('status').equals('to_read').toArray()
    expect(added).toHaveLength(1)
    expect(screen.queryByRole('button', { name: `${t.recommendations.addToRead}: The Martian` })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: `${t.recommendations.dismiss}: Artemis` }))
    expect(await screen.findByText(t.recommendations.dismissed('Artemis'))).toBeInTheDocument()
    // The pick leaves once the dismissed list is read back from the database, which can take more than one tick.
    await waitFor(() => expect(screen.queryByRole('button', { name: `${t.recommendations.dismiss}: Artemis` })).not.toBeInTheDocument())
    expect((await services.db.settings.get('recommendationsDismissed'))?.value).toHaveLength(1)
  })

  it('asks for ratings before it has anything to go on', async () => {
    await addManual('Unread', 'Someone')
    renderAt('/for-you')
    expect(await screen.findByText(t.recommendations.needRatings)).toBeInTheDocument()
  })
})

describe('genre suggestions', () => {
  it('prefills suggested genres when adding a book and learns from what was switched off', async () => {
    wikidataAnswer = sampleGenres
    const user = userEvent.setup()
    renderAt('/library')
    await user.type(screen.getByLabelText(t.screens.search.label), 'froken smilla')
    await user.click((await screen.findAllByText('Frøken Smillas fornemmelse for sne', {}, { timeout: 3000 }))[0]!)
    await user.click((await screen.findAllByRole('link', { name: /Smilla/ }))[0]!)

    const group = await screen.findByRole('group', { name: t.genres.suggested }, { timeout: 3000 })
    const crime = within(group).getByRole('button', { name: /Crime & mystery/ })
    const thriller = within(group).getByRole('button', { name: /Thriller/ })
    expect(crime).toHaveAttribute('aria-pressed', 'true')
    expect(thriller).toHaveAttribute('aria-pressed', 'true')
    expect(within(group).getByText(t.genres.from(['Wikidata']))).toBeInTheDocument()
    await user.click(thriller)
    expect(thriller).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: t.screens.add.submit }))

    await screen.findByRole('button', { name: t.statusLong.to_read, pressed: true })
    const categories = await services.db.categories.toArray()
    expect(categories.map((c) => c.name)).toEqual(['Crime & mystery'])
    const [entry] = await services.db.entries.toArray()
    expect(entry!.categoryIds).toEqual([categories[0]!.id])
    expect((await services.db.settings.get('genreLearning'))?.value).toMatchObject({ 'a:peter høeg': { thriller: -1 } })
  })

  it('suggests a genre on a book without one, from the author\'s other books', async () => {
    const user = userEvent.setup()
    const krimi = await services.collections.createCategory({ name: 'Krimi', kind: 'genre', isFiction: true })
    await services.library.addManual({ title: 'Kvinden i buret', authors: ['Jussi Adler-Olsen'] }, { categoryIds: [krimi] })
    await services.library.addManual({ title: 'Fasandræberne', authors: ['Jussi Adler-Olsen'] }, { categoryIds: [krimi] })
    const id = await addManual('Journal 64', 'Jussi Adler-Olsen')
    renderAt(`/book/${id}`)

    const group = await screen.findByRole('group', { name: t.genres.bookHint }, { timeout: 3000 })
    await user.click(within(group).getByRole('button', { name: /Krimi/ }))
    await waitFor(async () => expect((await services.db.entries.get(id))!.categoryIds).toEqual([krimi]))
    await waitFor(() => expect(screen.queryByRole('group', { name: t.genres.bookHint })).not.toBeInTheDocument())
  })

  it('suggests genres for the whole library and applies them', async () => {
    const user = userEvent.setup()
    const krimi = await services.collections.createCategory({ name: 'Krimi', kind: 'genre', isFiction: true })
    await services.library.addManual({ title: 'Kvinden i buret', authors: ['Jussi Adler-Olsen'] }, { categoryIds: [krimi] })
    await services.library.addManual({ title: 'Fasandræberne', authors: ['Jussi Adler-Olsen'] }, { categoryIds: [krimi] })
    const a = await addManual('Journal 64', 'Jussi Adler-Olsen')
    const b = await addManual('Marco effekten', 'Jussi Adler-Olsen')
    const c = await addManual('Something else', 'Nobody Known')
    renderAt('/profile?tab=books')
    expect(await screen.findByText(t.genres.backfill.openHint(3))).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: t.genres.backfill.open }))

    expect(await screen.findByText(t.genres.backfill.done(3), {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByText(t.genres.backfill.noSuggestion)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: t.genres.backfill.applyAll(2) }))
    // The books are applied one after another, in no set order, so wait for both.
    await waitFor(async () => expect((await services.db.entries.get(b))!.categoryIds).toEqual([krimi]))
    await waitFor(async () => expect((await services.db.entries.get(a))!.categoryIds).toEqual([krimi]))
    expect((await services.db.entries.get(c))!.categoryIds).toEqual([])
    await waitFor(() => expect(screen.getAllByText(new RegExp(t.genres.backfill.applied))).toHaveLength(2))
  })
})

describe('pages read', () => {
  it('shows pages read today, this week, this month and this year on Home and opens each on its own screen', async () => {
    const user = userEvent.setup()
    const a = await addManual('Kongens fald', 'Johannes V. Jensen', 'reading', 300)
    const b = await addManual('Himmerlandshistorier', 'Johannes V. Jensen', 'reading', 200)
    await services.library.logPage(a, 40)
    await services.library.logPage(b, 15)
    renderAt('/')
    const p = t.screens.pagesRead

    // Every period holds today, so each shows the 55 pages just logged.
    const card = await screen.findByRole('region', { name: p.homeLabel })
    for (const key of ['today', 'week', 'month', 'year'] as const)
      await waitFor(() => expect(within(card).getByTestId(`pages-read-${key}`)).toHaveAccessibleName(p.tileLabel(p.windows[key], '55')))

    await user.click(within(card).getByTestId('pages-read-week'))
    expect(await screen.findByRole('heading', { name: p.title, level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('pages-window-week')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pages-breakdown')).toHaveAttribute('data-period', 'week')
    expect(screen.getByRole('heading', { name: p.perDay })).toBeInTheDocument()

    // Today has no chart, only the books behind the pages, most pages first.
    await user.click(screen.getByTestId('pages-window-today'))
    await waitFor(() => expect(screen.getByTestId('pages-breakdown')).toHaveAttribute('data-period', 'today'))
    expect(screen.queryByRole('heading', { name: p.perDay })).not.toBeInTheDocument()
    const books = within(screen.getByRole('region', { name: p.books })).getAllByRole('link')
    expect(books.map((l) => l.textContent)).toEqual([expect.stringContaining('Kongens fald'), expect.stringContaining('Himmerlandshistorier')])
    expect(books[0]).toHaveTextContent(p.bookPages('40'))

    await user.click(screen.getByTestId('pages-window-year'))
    expect(await screen.findByRole('heading', { name: p.perMonth })).toBeInTheDocument()
  })

  it('stays off Home until the library has a book', async () => {
    renderAt('/')
    // The empty Currently reading list shows once the library has loaded.
    await screen.findByText(t.screens.home.empty)
    await screen.findByRole('region', { name: t.screens.weekly.label })
    expect(screen.queryByTestId('pages-read-card')).not.toBeInTheDocument()
  })
})

describe('weekly pages goal', () => {
  it('sets a weekly goal on Home and fills the week from the page logged on a book in the card', async () => {
    const user = userEvent.setup()
    const entryId = await addManual('Kongens fald', 'Johannes V. Jensen', 'reading', 300)
    await services.library.logPage(entryId, 20)
    renderAt('/')
    const w = t.screens.weekly

    const card = await screen.findByRole('region', { name: w.label })
    await user.click(within(card).getByRole('button', { name: '100 pages a week' }))
    expect((await services.db.settings.get('weeklyPagesGoal'))?.value).toBe(100)
    await waitFor(() => expect(within(card).getByTestId('weekly-pages')).toHaveTextContent('20 / 100 pages'))

    // The book being read sits in the card, and no separate list repeats it.
    expect(within(card).getByRole('list', { name: w.reading })).toHaveTextContent('Kongens fald')
    // Home's own goal query can land a moment after the card's.
    await waitFor(() => expect(screen.queryByRole('heading', { name: t.screens.home.title, level: 1 })).not.toBeInTheDocument())
    expect(within(card).queryByLabelText('Pages today')).not.toBeInTheDocument()

    // Logging the page you are on adds the pages since the last log to the week.
    await user.type(within(card).getByLabelText(t.screens.log.label), '85')
    await user.click(within(card).getByRole('button', { name: t.screens.log.submit }))
    expect(await within(card).findByText(t.screens.log.logged(65))).toBeInTheDocument()
    await waitFor(() => expect(within(card).getByTestId('weekly-pages')).toHaveTextContent('85 / 100 pages'))
    const sessions = await services.db.sessions.toArray()
    expect(sessions.map((s) => [s.fromPage, s.toPage])).toContainEqual([20, 85])
    expect(within(card).getByTestId('weekly-bar')).toHaveAttribute('data-intensity', '4')
    // The buddy talks about the week.
    await waitFor(() => expect(screen.getByTestId('beagle-buddy')).toHaveAttribute('data-mood', 'excited'))

    await user.type(within(card).getByLabelText(t.screens.log.label), '105')
    await user.click(within(card).getByRole('button', { name: t.screens.log.submit }))
    await waitFor(() => expect(within(card).getByTestId('weekly-bar')).toHaveAttribute('data-intensity', '5'))
    expect(within(card).getByText(new RegExp(w.reached))).toBeInTheDocument()
    // Reaching it is a milestone the buddy cheers with confetti, once.
    await waitFor(async () => expect((await services.db.settings.get('buddyCelebrated'))?.value).toContainEqual(expect.stringMatching(/^weekly:/)))
  })

  it('points to the library when nothing is being read', async () => {
    await services.db.settings.put({ key: 'weeklyPagesGoal', value: 200 })
    renderAt('/')
    const card = await screen.findByRole('region', { name: t.screens.weekly.label })
    expect(within(card).getByText(t.screens.weekly.noBook)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: t.screens.weekly.startBook })).toHaveAttribute('href', '/library')
  })

  it('saves and removes the weekly goal in Profile', async () => {
    const user = userEvent.setup()
    renderAt('/profile')
    const w = t.screens.profile.weeklyGoal
    const input = await screen.findByLabelText(w.pages)
    await user.type(input, '250')
    const section = input.closest('section')!
    await user.click(within(section as HTMLElement).getByRole('button', { name: t.common.save }))
    expect(await screen.findByText(w.saved)).toBeInTheDocument()
    expect((await services.db.settings.get('weeklyPagesGoal'))?.value).toBe(250)
    await user.clear(screen.getByLabelText(w.pages))
    await user.click(within(screen.getByLabelText(w.pages).closest('section') as HTMLElement).getByRole('button', { name: t.common.save }))
    expect(await screen.findByText(w.removed)).toBeInTheDocument()
    expect(await services.db.settings.get('weeklyPagesGoal')).toBeUndefined()
  })
})

describe('profile sub-tabs', () => {
  it('opens Goals by default, switches tabs into the URL and opens a tab from a deep link', async () => {
    const user = userEvent.setup()
    const tabs = t.screens.profile.tabs
    const router = renderAt('/profile')
    expect(await screen.findByRole('tab', { name: tabs.goals, selected: true })).toBeInTheDocument()
    expect(await screen.findByLabelText(t.screens.profile.weeklyGoal.pages)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: t.screens.profile.appearance.title })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: tabs.look }))
    expect(router.state.location.search).toBe('?tab=look')
    expect(await screen.findByRole('heading', { name: t.screens.profile.appearance.title })).toBeInTheDocument()
    expect(screen.queryByLabelText(t.screens.profile.weeklyGoal.pages)).not.toBeInTheDocument()

    // Arrow keys move between tabs.
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: tabs.data, selected: true })).toHaveFocus()
    expect(router.state.location.search).toBe('?tab=data')

    // Back to the default tab drops the parameter.
    await user.click(screen.getByRole('tab', { name: tabs.goals }))
    expect(router.state.location.search).toBe('')

    await act(() => router.navigate('/profile?tab=about'))
    expect(await screen.findByRole('tab', { name: tabs.about, selected: true })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t.screens.profile.about.title })).toBeInTheDocument()

    // An unknown tab falls back to Goals.
    await act(() => router.navigate('/profile?tab=nope'))
    expect(await screen.findByRole('tab', { name: tabs.goals, selected: true })).toBeInTheDocument()
  })
})

describe('lost library warning', () => {
  const lost = t.screens.profile.lost

  it('warns when the library is empty but this device had books, and leads to the backup import', async () => {
    const user = userEvent.setup()
    localStorage.setItem(`readhound.bookCount.${services.db.name}`, '12')
    const router = renderAt('/')
    const banner = await screen.findByRole('alert', { name: lost.title })
    expect(banner).toHaveTextContent(lost.body(12))
    await user.click(within(banner).getByRole('link', { name: lost.restore }))
    expect(router.state.location.pathname).toBe('/profile')
    expect(router.state.location.search).toBe('?tab=data')
    // Starting fresh forgets the old count.
    await user.click(screen.getByRole('button', { name: lost.startFresh }))
    await waitFor(() => expect(screen.queryByRole('alert', { name: lost.title })).not.toBeInTheDocument())
    expect(localStorage.getItem(`readhound.bookCount.${services.db.name}`)).toBeNull()
  })

  it('notes the book count, and removing the last book during a visit is not a loss', async () => {
    const entryId = await addManual('Dune', 'Frank Herbert')
    renderAt('/library')
    expect(await screen.findByText('Dune')).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(`readhound.bookCount.${services.db.name}`)).toBe('1'))
    await act(() => services.library.deleteEntry(entryId))
    await waitFor(() => expect(localStorage.getItem(`readhound.bookCount.${services.db.name}`)).toBeNull())
    expect(screen.queryByRole('alert', { name: lost.title })).not.toBeInTheDocument()
  })
})

describe('book world map', () => {
  const m = t.screens.worldMap

  it('says the map is blank before any book is finished or started', async () => {
    await addManual('Later', 'Some Author', 'to_read')
    renderAt('/map')
    expect(await screen.findByRole('heading', { name: m.title })).toBeInTheDocument()
    expect(await screen.findByText(m.empty)).toBeInTheDocument()
    expect(screen.queryByTestId('world-map')).not.toBeInTheDocument()
  })

  it('draws a place per finished book, each opening its book, and keeps the books being read in the fog', async () => {
    const user = userEvent.setup()
    const hobbit = await addManual('The Hobbit', 'J. R. R. Tolkien', 'finished')
    await addManual('Dune', 'Frank Herbert', 'reading')
    const router = renderAt('/map')
    const map = await screen.findByRole('group', { name: m.mapLabel })
    // Only the finished book is on the map; Zico waits at it until pages are logged in Dune.
    expect(screen.getByTestId('world-map-status')).toHaveTextContent(m.status.waiting('The Hobbit', 'Dune'))
    expect(within(map).getAllByRole('link')).toHaveLength(1)
    expect(within(map).queryByRole('link', { name: /Dune/ })).not.toBeInTheDocument()
    expect(within(map).getByTestId('map-home')).toBeInTheDocument()
    expect(within(map).getByTestId('map-fog')).toBeInTheDocument()
    expect(within(map).getByTestId('map-camp')).toBeInTheDocument()
    expect(within(map).getByTestId('map-zico')).toBeInTheDocument()
    expect(screen.getByTestId('map-adventures')).toBeInTheDocument()
    const place = within(map).getByRole('link', { name: /^The Hobbit: \w+, finished / })
    expect(place).toHaveAttribute('href', `/book/${hobbit}`)
    expect(screen.getByTestId('legend-castle')).toBeInTheDocument()
    await user.click(place)
    await waitFor(() => expect(router.state.location.pathname).toBe(`/book/${hobbit}`))
  })

  it('sends Zico into the fog as far as the book last logged is read, from his home village before any book is finished', async () => {
    const dune = await addManual('Dune', 'Frank Herbert', 'reading', 400)
    await services.library.logPage(dune, 100)
    renderAt('/map')
    const map = await screen.findByRole('group', { name: m.mapLabel })
    expect(await screen.findByTestId('world-map-status')).toHaveTextContent(m.status.travelling(25, 'Dune'))
    expect(within(map).queryAllByRole('link')).toHaveLength(0)
    expect(within(map).getByTestId('map-home')).toBeInTheDocument()
    expect(within(map).getByTestId('map-travelled')).toBeInTheDocument()
    expect(within(map).queryByTestId('map-camp')).not.toBeInTheDocument()
  })

  it('peeks at the map from Home and links to it from Stats', async () => {
    await addManual('The Hobbit', 'J. R. R. Tolkien', 'finished')
    const router = renderAt('/')
    const card = await screen.findByRole('region', { name: m.homeLabel })
    expect(card).toHaveTextContent(m.places(1))
    expect(within(card).getByRole('link')).toHaveAttribute('href', '/map')
    await act(() => router.navigate('/stats'))
    // Stats loads its chart libraries lazily on the first visit, which can take a moment.
    expect(await screen.findByRole('link', { name: m.open }, { timeout: 5000 })).toHaveAttribute('href', '/map')
  })
})

describe("Zico's dream journal", () => {
  const d = t.dreams
  /**
   * A ticking clock at a fixed local date and hour. Zico dreams on about one
   * night in four, decided by the date: the night before 24 November 2026 has
   * a dream, the night before the 25th none.
   */
  function clockAt(day: number, hour: number): Clock {
    const offset = new Date(2026, 10, day, hour, 0, 0, 0).getTime() - Date.now()
    return { now: () => new Date(Date.now() + offset), timeZone: systemClock.timeZone }
  }

  /** A book that has been read for some days, so it is on Zico's mind tonight. */
  async function readingForDays(title: string, author: string, days = 5) {
    const entryId = await addManual(title, author, 'reading')
    const started = new Date(services.clock.now().getTime() - days * 86_400_000).toISOString()
    await services.db.entries.update(entryId, { addedAt: started })
    await services.db.reads.where({ entryId }).modify({ startedOn: started.slice(0, 10) })
    return entryId
  }

  /** The app has settled once it has noted the achievements and challenges already done on first load. */
  async function appSettled() {
    await waitFor(async () => {
      expect(await services.db.settings.get('achievementsSeen')).toBeDefined()
      expect(await services.db.settings.get('challengesCelebrated')).toBeDefined()
    })
  }

  /** Home has settled once Zico has said hello. */
  async function homeSettled() {
    expect(await screen.findByTestId('beagle-buddy', {}, { timeout: 5000 })).toBeInTheDocument()
    await screen.findByRole('region', { name: t.screens.weekly.label })
    await waitFor(async () => expect((await services.db.settings.get('buddyIntroduced'))?.value).toBe(true))
    await appSettled()
  }

  it('tells last night’s dream on Home in the morning, until it is closed', async () => {
    services = { ...services, clock: clockAt(24, 8) }
    await readingForDays('Assassin’s Apprentice', 'Robin Hobb')
    const user = userEvent.setup()
    renderAt('/')
    const card = await screen.findByTestId('dream-card', {}, { timeout: 5000 })
    expect(within(card).getByRole('heading', { name: d.card.title })).toBeInTheDocument()
    expect(within(card).getByTestId('dream-text').textContent).toMatch(/Assassin’s Apprentice|Robin Hobb/)
    expect(await within(card).findByRole('link', { name: /Assassin’s Apprentice/ })).toHaveAttribute('href', expect.stringMatching(/^\/book\//))
    await user.click(within(card).getByRole('button', { name: d.card.close }))
    await waitFor(() => expect(screen.queryByTestId('dream-card')).not.toBeInTheDocument())
  })

  it('has no dream card on a morning after a night without a dream', async () => {
    services = { ...services, clock: clockAt(25, 8) }
    await readingForDays('Assassin’s Apprentice', 'Robin Hobb')
    renderAt('/')
    await homeSettled()
    expect(screen.queryByTestId('dream-card')).not.toBeInTheDocument()
  })

  it('keeps the dream card off Home after the morning', async () => {
    services = { ...services, clock: clockAt(24, 12) }
    await readingForDays('Assassin’s Apprentice', 'Robin Hobb')
    renderAt('/')
    await homeSettled()
    expect(screen.queryByTestId('dream-card')).not.toBeInTheDocument()
  })

  it('keeps the nights Zico dreamt since the first book, opened from Zico on Home', async () => {
    services = { ...services, clock: clockAt(24, 12) }
    await readingForDays('The Hobbit', 'J. R. R. Tolkien', 20)
    const user = userEvent.setup()
    const router = renderAt('/')
    await user.click(await screen.findByTestId('buddy-dreams', {}, { timeout: 5000 }))
    expect(router.state.location.pathname).toBe('/dreams')
    expect(await screen.findByRole('heading', { name: d.title })).toBeInTheDocument()
    const entries = await screen.findAllByTestId('dream-entry')
    // Added on 4 November: of the twenty nights since, he dreamt before the 6th, the 19th and the 24th.
    expect(entries).toHaveLength(3)
    expect(within(entries[0]!).getByText(d.lastNight)).toBeInTheDocument()
    expect(entries[0]!.textContent).toMatch(/Hobbit|Tolkien/)
    expect(entries[1]!.textContent).toContain(d.night(dayLabel('2026-11-19', { weekday: 'short', day: 'numeric', month: 'short' })))
  })

  it('dreams generic dreams with an empty library', async () => {
    services = { ...services, clock: clockAt(24, 12) }
    renderAt('/dreams')
    const [entry] = await screen.findAllByTestId('dream-entry')
    expect(t.dreams.words.generic.some((g) => entry!.textContent!.includes(g))).toBe(true)
    expect(screen.getByText(d.emptyHint)).toBeInTheDocument()
    await appSettled()
  })

  it('says so when Zico has not dreamt yet', async () => {
    services = { ...services, clock: clockAt(25, 12) }
    renderAt('/dreams')
    expect(await screen.findByTestId('no-dreams')).toHaveTextContent(d.noDreams)
    expect(screen.queryByTestId('dream-entry')).not.toBeInTheDocument()
    await appSettled()
  })

  it('shows the dream card any time of day with the demo switch, also after a night without a dream', async () => {
    services = { ...services, clock: clockAt(25, 15) }
    const user = userEvent.setup()
    const router = renderAt('/demo')
    await user.click(await screen.findByRole('button', { name: t.demo.enter }))
    await screen.findByText(t.demo.banner, {}, { timeout: 5000 })
    await act(() => router.navigate('/profile?tab=about'))
    await user.click(await screen.findByRole('switch', { name: t.screens.profile.demo.dream }))
    await act(() => router.navigate('/'))
    expect(await screen.findByTestId('dream-card', {}, { timeout: 5000 })).toBeInTheDocument()
    // The journal has last night's dream too.
    await act(() => router.navigate('/dreams'))
    const entries = await screen.findAllByTestId('dream-entry')
    expect(within(entries[0]!).getByText(d.lastNight)).toBeInTheDocument()
  })
})
