import { buildStatsModel } from './stats/model'
import {
  daysTaken,
  isNewPostcard,
  mixColour,
  postcardPalette,
  postcardPlace,
  postcards,
  postcardScene,
  POSTCARD_SCENES,
  seededRandom,
} from './postcards'
import type { Author, Category, Edition, LibraryEntry, Note, Read, Work } from './types'

const entry = (id: string, categoryIds: string[] = [], rating?: number): LibraryEntry => ({
  id,
  editionId: `ed-${id}`,
  status: 'finished',
  addedAt: '2026-01-01T09:00:00.000Z',
  statusChangedAt: '2026-01-01T09:00:00.000Z',
  categoryIds,
  favourite: false,
  rating,
})
const edition = (id: string, title: string, pageCount?: number) =>
  ({ id: `ed-${id}`, workId: `w-${id}`, title, pageCount, coverUrl: `https://covers.example/${id}.jpg`, overrides: {} }) as unknown as Edition
const work = (id: string) => ({ id: `w-${id}`, title: id, authorIds: ['au'] }) as unknown as Work
const author = { id: 'au', name: 'Ursula K. Le Guin', overrides: {} } as unknown as Author
const categories: Category[] = [
  { id: 'c-fantasy', name: 'Fantasy', kind: 'genre', isFiction: true },
  { id: 'c-shelf', name: 'Holiday reads', kind: 'shelf' },
  { id: 'c-crime', name: 'Krimi', kind: 'genre', isFiction: true },
]

function model(reads: Read[]) {
  return buildStatsModel({
    entries: [entry('a', ['c-shelf', 'c-fantasy'], 4.5), entry('b', ['c-crime']), entry('c')],
    editions: [edition('a', 'A Wizard of Earthsea', 183), edition('b', 'Smilla: A Novel', 410), edition('c', 'Untitled')],
    works: [work('a'), work('b'), work('c')],
    authors: [author],
    reads,
    sessions: [],
    categories,
  })
}

const finished = (id: string, entryId: string, startedOn: string, endedOn: string, extra: Partial<Read> = {}): Read => ({
  id,
  entryId,
  startedOn,
  endedOn,
  outcome: 'finished',
  ...extra,
})

describe('postcards', () => {
  it('gives every finished read a card, newest finish first, and none for open or abandoned reads', () => {
    const cards = postcards(
      model([
        finished('r1', 'a', '2026-03-01', '2026-03-14'),
        finished('r2', 'b', '2026-05-01', '2026-05-03'),
        { id: 'r3', entryId: 'c', startedOn: '2026-06-01' },
        { id: 'r4', entryId: 'c', startedOn: '2026-04-01', endedOn: '2026-04-02', outcome: 'dnf' },
      ]),
    )
    expect(cards.map((c) => c.id)).toEqual(['r2', 'r1'])
    expect(cards[1]).toMatchObject({
      entryId: 'a',
      title: 'A Wizard of Earthsea',
      authors: ['Ursula K. Le Guin'],
      finishedOn: '2026-03-14',
      coverUrl: 'https://covers.example/a.jpg',
    })
  })

  it('sends the card from the world of the book’s genre, by the reader’s own category names too', () => {
    const cards = postcards(model([finished('r1', 'a', '2026-03-01', '2026-03-14'), finished('r2', 'b', '2026-05-01', '2026-05-03')]))
    expect(cards.find((c) => c.id === 'r1')).toMatchObject({ genre: 'fantasy', scene: 'castle' })
    // "Krimi" is the Danish name for crime.
    expect(cards.find((c) => c.id === 'r2')).toMatchObject({ genre: 'crime', scene: 'city' })
  })

  it('picks a calm scene for a book without a genre, the same one every time', () => {
    const [card] = postcards(model([finished('r1', 'c', '2026-03-01', '2026-03-14')]))
    expect(card!.genre).toBeUndefined()
    expect(['seaside', 'meadow', 'mountains']).toContain(card!.scene)
    expect(postcards(model([finished('r1', 'c', '2026-03-01', '2026-03-14')]))[0]).toEqual(card)
  })

  it('mentions a reread first, then the quotes kept', () => {
    const reads = [finished('r1', 'b', '2025-01-01', '2025-01-10'), finished('r2', 'b', '2026-02-01', '2026-02-10')]
    const [second, first] = postcards(model(reads))
    expect(second!.fact).toEqual({ kind: 'reread', times: 2 })
    expect(first!.fact.kind).not.toBe('reread')
    const quote = { id: 'n', entryId: 'b', kind: 'quote', text: 'Snow', createdAt: '', updatedAt: '' } as Note
    expect(postcards(model([reads[0]!]), [quote, { ...quote, id: 'n2' }])[0]!.fact).toEqual({ kind: 'quotes', count: 2 })
  })

  it('tells pages and days only when the start of the read is known', () => {
    const facts = (extra: Partial<Read>) => postcards(model([finished('r1', 'b', '2026-05-01', '2026-05-03', extra)]))[0]!.fact
    expect(facts({})).toEqual({ kind: 'pagesDays', pages: 410, days: 3 })
    expect(facts({ startUnknown: true })).toEqual({ kind: 'pages', pages: 410 })
    expect(facts({ startPage: 100 })).toEqual({ kind: 'pages', pages: 410 })
  })

  it('has something to say about a book with no pages, dates or rating', () => {
    expect(postcards(model([finished('r1', 'c', '2026-03-01', '2026-03-01', { startUnknown: true })]))[0]!.fact).toEqual({ kind: 'plain' })
  })
})

describe('postcard helpers', () => {
  it('counts both the start and the finish day', () => {
    expect(daysTaken('2026-12-08', '2026-12-08')).toBe(1)
    expect(daysTaken('2026-03-28', '2026-03-30')).toBe(3)
    expect(daysTaken('2025-12-31', '2026-01-01')).toBe(2)
  })

  it('leaves a subtitle off the front', () => {
    expect(postcardPlace('Smilla: A Novel')).toBe('Smilla')
    expect(postcardPlace('Dune – Book One')).toBe('Dune')
    expect(postcardPlace('A Wizard of Earthsea')).toBe('A Wizard of Earthsea')
  })

  it('announces a postcard as new for two weeks after the finish, until it is opened', () => {
    const card = { id: 'r1', finishedOn: '2026-12-01' }
    expect(isNewPostcard(card, new Set(), '2026-12-08')).toBe(true)
    expect(isNewPostcard(card, new Set(), '2026-12-14')).toBe(true)
    expect(isNewPostcard(card, new Set(), '2026-12-15')).toBe(false)
    expect(isNewPostcard(card, new Set(['r1']), '2026-12-08')).toBe(false)
  })

  it('draws the same numbers from the same seed', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const first = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(first)
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true)
  })

  it('tints every scene by the cover and stamps the cover colour', () => {
    const red = { r: 200, g: 30, b: 40 }
    for (const scene of POSTCARD_SCENES) {
      const palette = postcardPalette(scene, red)
      expect(palette.stamp).toBe('#c81e28')
      for (const colour of [palette.skyTop, palette.skyBottom, palette.far, palette.near, palette.glow, palette.detail]) expect(colour).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(postcardPalette('castle', red).skyTop).not.toBe(postcardPalette('castle', { r: 20, g: 120, b: 60 }).skyTop)
  })

  it('mixes colours', () => {
    expect(mixColour('#000000', { r: 255, g: 255, b: 255 }, 0.5)).toBe('#808080')
    expect(mixColour('#102030', { r: 0, g: 0, b: 0 }, 0)).toBe('#102030')
  })

  it('maps every genre-less seed to a scene', () => {
    for (let seed = 0; seed < 6; seed++) expect(POSTCARD_SCENES).toContain(postcardScene(undefined, seed))
  })
})
