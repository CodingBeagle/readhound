/**
 * Pure mapping from Google Books JSON to the app's source types.
 * Field notes come from the design doc ("Google Books adapter").
 */
import type { AuthorRef, EditionDetails, SearchResult, SourceRef } from '../types'

// --- Raw Google Books shapes (only the fields we read) ---

interface GbIdentifier {
  type: string
  identifier: string
}

interface GbImageLinks {
  smallThumbnail?: string
  thumbnail?: string
  small?: string
  medium?: string
}

export interface GbVolumeInfo {
  title?: string
  subtitle?: string
  authors?: string[]
  publisher?: string
  /** "2025", "2025-03" or "2025-03-14". */
  publishedDate?: string
  description?: string
  industryIdentifiers?: GbIdentifier[]
  pageCount?: number
  printedPageCount?: number
  printType?: string
  categories?: string[]
  imageLinks?: GbImageLinks
  /** ISO 639-1, e.g. "da". */
  language?: string
}

export interface GbVolume {
  id: string
  volumeInfo?: GbVolumeInfo
}

export interface GbVolumesResponse {
  totalItems?: number
  /** Missing when nothing matched. */
  items?: GbVolume[]
}

// --- Helpers ---

export function gbRef(id: string): SourceRef {
  return { source: 'googlebooks', id }
}

/** Google Books has no author records; the name is the author's identity within this source. */
export function gbAuthors(names: string[] | undefined): AuthorRef[] {
  return (names ?? []).map((n) => n.trim()).filter(Boolean).map((name) => ({ ref: gbRef(name), name }))
}

/** ISO 639-1 → ISO 639-2/B, the codes the app stores (as Open Library uses). Others pass through. */
const LANGUAGES: Record<string, string> = {
  da: 'dan',
  en: 'eng',
  sv: 'swe',
  no: 'nor',
  nb: 'nob',
  nn: 'nno',
  is: 'ice',
  fi: 'fin',
  de: 'ger',
  nl: 'dut',
  fr: 'fre',
  es: 'spa',
  it: 'ita',
  pt: 'por',
  pl: 'pol',
  cs: 'cze',
  ru: 'rus',
  uk: 'ukr',
  el: 'gre',
  tr: 'tur',
  zh: 'chi',
  ja: 'jpn',
  ko: 'kor',
  ar: 'ara',
  he: 'heb',
  hu: 'hun',
  ro: 'rum',
  la: 'lat',
}

export function languageCode(code: string | undefined): string | undefined {
  const lower = code?.trim().toLowerCase()
  if (!lower || lower === 'un') return undefined
  return LANGUAGES[lower.split('-')[0]!] ?? lower
}

/** First 4-digit year of `publishedDate`. */
export function parseYear(date: string | undefined): number | undefined {
  const match = date?.match(/\b(\d{4})\b/)
  return match ? Number(match[1]) : undefined
}

/** The thumbnail over https, without the page-curl effect Google adds. */
export function coverUrl(links: GbImageLinks | undefined): string | undefined {
  const url = links?.thumbnail ?? links?.smallThumbnail
  if (!url) return undefined
  return url.replace(/^http:\/\//, 'https://').replace(/&edge=curl/g, '')
}

/** Volume descriptions may hold simple HTML (`<p>`, `<br>`, `<i>`); keep the text and paragraph breaks. */
export function plainText(html: string | undefined): string | undefined {
  if (!html) return undefined
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text || undefined
}

function identifiers(info: GbVolumeInfo, type: 'ISBN_10' | 'ISBN_13'): string[] {
  return (info.industryIdentifiers ?? []).filter((i) => i.type === type).map((i) => i.identifier.replace(/[^0-9X]/gi, '').toUpperCase())
}

/** "Fiction / Literary" → ["Fiction", "Literary"], duplicates dropped. */
export function subjects(categories: string[] | undefined): string[] {
  return [...new Set((categories ?? []).flatMap((c) => c.split('/')).map((s) => s.trim()).filter(Boolean))]
}

function pageCount(info: GbVolumeInfo): number | undefined {
  const pages = info.printedPageCount ?? info.pageCount
  return pages && pages > 0 ? pages : undefined
}

// --- Mappers ---

/** A volume is one edition. Google Books has no works, so the volume also stands in as its own work. */
export function mapVolume(volume: GbVolume): EditionDetails | null {
  const info = volume.volumeInfo
  if (!info?.title) return null
  const ref = gbRef(volume.id)
  return {
    edition: ref,
    work: ref,
    title: info.title,
    subtitle: info.subtitle,
    authors: gbAuthors(info.authors),
    isbn10: identifiers(info, 'ISBN_10'),
    isbn13: identifiers(info, 'ISBN_13'),
    publishers: info.publisher ? [info.publisher] : [],
    publishDate: info.publishedDate,
    publishYear: parseYear(info.publishedDate),
    pageCount: pageCount(info),
    language: languageCode(info.language),
    coverUrl: coverUrl(info.imageLinks),
    subjects: subjects(info.categories),
    description: plainText(info.description),
  }
}

export function mapSearchVolume(volume: GbVolume): SearchResult | null {
  const info = volume.volumeInfo
  if (!info?.title) return null
  const language = languageCode(info.language)
  return {
    work: gbRef(volume.id),
    title: info.title,
    authors: gbAuthors(info.authors),
    // publishedDate is this edition's date (often a translation), not the work's first publication.
    editionCount: 1,
    medianPageCount: pageCount(info),
    coverUrl: coverUrl(info.imageLinks),
    languages: language ? [language] : [],
  }
}

/** Books only (no magazines), in Google's relevance order. */
export function mapSearchResponse(response: GbVolumesResponse): SearchResult[] {
  return (response.items ?? [])
    .filter((v) => v.volumeInfo?.printType !== 'MAGAZINE')
    .map(mapSearchVolume)
    .filter((r): r is SearchResult => r !== null)
}
