# Readhound: book reading app design

This is the design document for the app and the specification it is implemented from. It is written so a developer can build and extend the app without further context. Everything outside **Open questions** is decided. Technical details without an explicit decision (debounce times, cache lifetimes, length buckets, the rating scale) are reasonable defaults and can be changed. The tech stack and local-only storage are decided; see those sections.

## Overview

**Name:** Readhound. Use it for the app title, PWA manifest name, and the Open Library User-Agent (`Readhound/<version> (<contact email>)`).

**Goal:** a personal app for tracking the books you're currently reading, organizing books into categories, and showing many kinds of statistics about your reading. Specs below are written from the reader's point of view ("I").

**Users:** one reader per device (personal use, no accounts).

**Platform:** cross-platform in the long run (mobile and web). Version 1 is a web app designed mobile-first, so it works well on a phone screen and scales up to desktop.

**Principle:** books come from an external catalog of published books wherever possible. Typing a book in by hand is the last resort.

## Book sources

**Sources:** Open Library is the main catalog source. Google Books is the second, asked only when Open Library finds nothing and only once the reader has saved their own Google Books API key (see "Google Books adapter"). Manual entry is the fallback when no source finds a book. The Open Library API is documented at [openlibrary.org/developers/api](https://openlibrary.org/developers/api).

**Extensibility:** each catalog is an adapter behind one shared interface, so more sources can be added as extra fallbacks without changing the rest of the app. Each adapter can:

- search by free text (title, author or both)
- look up a book by ISBN
- fetch full details for an edition and its work
- return results in the app's own book format, tagged with the source name and the source's ID

**Lookup order:** the app asks each configured source in priority order (Open Library, then Google Books) and shows results from the first one that returns matches. This applies to ISBN lookups (typed or scanned), text searches and the Goodreads import. An error from the first source is shown as an error; a fallback source that fails (no answer, refused key, quota used up) counts as finding nothing. If nothing is found, it offers manual entry, prefilled with what the user already typed. Recommendations stay on Open Library: Google Books skips subject and popularity searches, which only recommendations use.

**Open Library rules to respect:**

- send a User-Agent naming the app and a contact email (raises the limit from 1 to 3 requests per second)
- only make requests on behalf of a person using the app, and cache what comes back
- load covers by cover ID from covers.openlibrary.org (loading by ISBN is limited to 100 per 5 minutes)
- debounce search-as-you-type, show a loading state, and retry once, since searches can take several seconds
- filter obvious noise such as "Summary of…" books, and rank results by edition count

### Source adapter interface

Types are written in TypeScript notation for precision; the tech stack is still open, so translate as needed.

```ts
type SourceId = "openlibrary" | "googlebooks" | "manual";

interface SourceRef { source: SourceId; id: string }   // e.g. { source: "openlibrary", id: "OL21745884W" }

interface SearchQuery { text?: string; title?: string; author?: string; isbn?: string; limit?: number }

interface SearchResult {          // one per work
  work: SourceRef;
  title: string;
  authors: { ref: SourceRef; name: string }[];
  firstPublishYear?: number;
  editionCount: number;
  medianPageCount?: number;
  coverUrl?: string;
  languages: string[];            // ISO 639-2/B codes, e.g. "dan", "eng"
}

interface EditionDetails {
  edition: SourceRef; work: SourceRef;
  title: string; subtitle?: string;
  authors: { ref: SourceRef; name: string }[];
  isbn10: string[]; isbn13: string[];
  publishers: string[]; publishDate?: string;   // raw string from source
  publishYear?: number;                          // parsed
  pageCount?: number; language?: string; format?: string;
  coverUrl?: string; subjects: string[]; description?: string;
}

interface BookSource {
  id: SourceId;
  search(q: SearchQuery, signal?: AbortSignal): Promise<SearchResult[]>;
  listEditions(work: SourceRef, opts?: { language?: string; limit?: number; offset?: number }): Promise<EditionDetails[]>;
  getEdition(edition: SourceRef): Promise<EditionDetails | null>;
  lookupIsbn(isbn: string): Promise<EditionDetails | null>;
  getWork(work: SourceRef): Promise<{ description?: string; subjects: string[] } | null>;
}
```

A `SourceRegistry` holds the adapters in priority order (`[OpenLibrarySource, GoogleBooksSource]`). The UI only talks to the registry, never to an adapter directly. A search hit links to the edition picker at `/library/work/:id`, with `?source=googlebooks` for Google Books hits (Open Library is the default).

### Open Library adapter

| Operation | Endpoint |
| --- | --- |
| Search | `GET https://openlibrary.org/search.json?q=…` (or `title=` / `author=`) with `fields=key,title,author_name,author_key,first_publish_year,edition_count,language,number_of_pages_median,cover_i&limit=20` |
| Editions of a work | `GET https://openlibrary.org/works/{OLID}/editions.json?limit=50&offset=…` |
| Edition | `GET https://openlibrary.org/books/{OLID}.json` |
| ISBN lookup | `GET https://openlibrary.org/isbn/{isbn}.json` (404 means not found) |
| Work | `GET https://openlibrary.org/works/{OLID}.json` |
| Cover image | `https://covers.openlibrary.org/b/id/{cover_id}-{size}.jpg`, where size is `S`, `M` or `L` |

**Field mapping notes:**

- `key` values look like `/works/OL21745884W`; store only the OLID part as `SourceRef.id`.
- Edition `languages` is `[{key:"/languages/dan"}]`; map to `"dan"`. It is often missing.
- Work `description` can be a string or `{type, value}`; normalise to a string.
- Edition `covers` is an array of cover IDs; use the first positive value. Search uses `cover_i`.
- `publish_date` is free text ("May 04, 2021", "2015-12-11", "2000"); parse the first 4-digit year into `publishYear`.
- Work `first_publish_year` is unreliable for older Danish books; show it, but let the user override.

**Behaviour:**

- Every request sends `User-Agent: <AppName>/<version> (<contact email>)`; app name and email are configuration values. Exception: browsers can't send a custom User-Agent to Open Library (its CORS preflight rejects the header), so the web app sends none and throttles itself to the unidentified limit of 1 request per second; the header and 3 requests per second apply only outside the browser (tests, a future native Capacitor HTTP layer).
- Client-side throttle: at most 3 requests per second; on HTTP 429 or a dropped connection, wait 1 second and retry once.
- Search input is debounced by 400 ms, and an in-flight search is cancelled when the query changes.
- Timeout 15 seconds per request; show a loading state after 300 ms.
- Result filtering: drop works whose title starts with "Summary of", "Summary and Analysis", "Study Guide" or "SUMMARY" (case-insensitive). Sort by relevance as returned, then by `edition_count` as a tie-breaker.
- Cache search responses for 24 hours and edition and work responses for 30 days, keyed by URL.
- Typing a valid ISBN-10 or ISBN-13 (hyphens and spaces stripped, checksum valid) into search runs `lookupIsbn` first.

### Google Books adapter

Google Books stopped answering requests without an API key in November 2026 (keyless calls get HTTP 429 with a daily quota of 0). Readhound has no backend, so it can't hold a shared secret; instead each reader can paste their own free key in Profile › Books › Book sources. Until a key is saved, the adapter makes no requests and finds nothing.

| Operation | Endpoint (every call adds `key=<the reader's key>`) |
| --- | --- |
| Search | `GET https://www.googleapis.com/books/v1/volumes?q=…&printType=books&maxResults=20`; `title` / `author` / `isbn` become `intitle:` / `inauthor:` / `isbn:` terms |
| ISBN lookup | `GET …/volumes?q=isbn:{isbn}`, then the full volume for the first hit (the hit alone if that fails) |
| Edition and work | `GET …/volumes/{id}` |

**Field mapping notes:**

- Google Books has no works: a volume is one edition and also its own work (same `SourceRef` id). `listEditions` returns just that volume, and search results have `editionCount` 1 and no `firstPublishYear` (`publishedDate` is the edition's date, often a translation's).
- Authors have no ids; the name is the author's `SourceRef.id` within this source.
- `language` is ISO 639-1 (`da`); map to the stored ISO 639-2/B code (`dan`). Unknown codes pass through, `un` is dropped.
- `printedPageCount` wins over `pageCount`. `industryIdentifiers` give `isbn10` / `isbn13`. `categories` such as `Fiction / Literary` are split into subjects.
- Covers are `imageLinks.thumbnail` over https, with `&edge=curl` removed. Descriptions can hold simple HTML, turned into plain text with paragraph breaks.
- Magazines and untitled volumes are dropped from search results.

**Behaviour:** at most 2 requests per second, the same retry and cache rules as Open Library (searches 24 hours, volumes 30 days, keyed by URL, which includes the key). Search results and the add step say "Not on Open Library, found on Google Books", and a book's details link to its Google Books page.

**The key** is a per-device preference in `localStorage` (`readhound.googleBooksKey`), never in the database or backups. Saving first tries one lookup with the key: a refusal (HTTP 400 or 403) is shown and the key is not saved; a used-up quota (429) or no answer still saves it, with a note. Profile shows whether Google Books is on, a Remove key button, and steps for getting a key (Google Cloud console: create a project, enable the Books API, create an API key, optionally restrict it to the Books API). The free quota is 1,000 requests a day per key.

## Data model

**Edition-first:** a book in the library is the specific edition the user owns, because page tracking and notes depend on the exact copy. Each edition links to its work (the book in general) for grouping editions and finding other books by the same author.

### Schema

All IDs are UUIDs generated by the app. All timestamps are stored in UTC (ISO 8601); calendar dates are stored as `YYYY-MM-DD` in the user's local time zone. `?` marks optional fields.

```ts
interface Work {
  id: string;
  sourceRef?: SourceRef;              // absent for manual works
  title: string;
  authorIds: string[];                // ordered
  firstPublishYear?: number;
  originalLanguage?: string;          // ISO 639-2/B, often user-supplied
  subjects: string[];                 // raw source subjects, suggestions only
  description?: string;
  medianPageCount?: number;
  fetchedAt?: string;
}

interface Edition {
  id: string;
  workId: string;
  sourceRef?: SourceRef;
  title: string; subtitle?: string;
  isbn13?: string; isbn10?: string;
  publisher?: string;
  publishYear?: number;
  pageCount?: number;
  language?: string;                  // language of this edition
  format?: "hardcover" | "paperback" | "ebook" | "audiobook" | "other";
  coverUrl?: string;                  // remote URL; a cover photo is a "readhound-cover:<id>" override
  borrowed: { pageCount?: boolean; coverUrl?: boolean };  // value taken from work or another edition
  overrides: Partial<Record<EditableField, unknown>>;   // user edits, win over source values
  fetchedAt?: string;
}

interface Author {
  id: string;
  sourceRef?: SourceRef;
  name: string;
  country?: string;                   // ISO 3166-1 alpha-2, for the map stat
  wikidataId?: string;
  overrides: Partial<Record<"name" | "country", unknown>>;
}

type Status = "to_read" | "reading" | "finished" | "dnf";

interface LibraryEntry {              // my copy of one edition; unique per editionId
  id: string;
  editionId: string;
  status: Status;
  addedAt: string;
  statusChangedAt: string;
  rating?: number;                    // scale open; store as 0.5–5 in 0.5 steps unless decided otherwise
  categoryIds: string[];
  favourite: boolean;
  owned?: boolean;                    // I own a copy; independent of status; absent (older records and backups) = not owned
}

interface Read {                      // one attempt at reading the book
  id: string;
  entryId: string;
  startedOn: string;                  // date
  endedOn?: string;                   // date, set when finished or DNF
  outcome?: "finished" | "dnf";       // absent while in progress
  stoppedAtPage?: number;             // for DNF
  startUnknown?: boolean;             // startedOn is a stand-in (Goodreads import); time-to-finish stats skip it
  startPage?: number;                 // page already reached when the read was added (read before); counted on no date
}

interface ReadingSession {
  id: string;
  readId: string;
  startedAt: string;                  // timestamp
  timeZone: string;                   // IANA zone the session was logged in, so its local date never moves
  durationMinutes?: number;
  fromPage: number;                   // page reached before the session
  toPage: number;                     // page reached after the session
  pagesRead: number;                  // toPage - fromPage, stored for fast stats
}

interface List     { id: string; name: string; description?: string; createdAt: string; sortOrder: number }
interface ListItem { listId: string; entryId: string; position: number; addedAt: string }
interface Category { id: string; name: string; kind: "genre" | "shelf"; isFiction?: boolean; colour?: string }

interface Note {
  id: string;
  entryId: string;
  readId?: string;
  page?: number;
  kind: "note" | "quote";
  text: string;                       // plain text with markdown allowed
  createdAt: string; updatedAt: string;
}

interface Goal { year: number; targetBooks?: number; targetPages?: number }

interface Setting { key: string; value: unknown }   // keys: src/domain/settings.ts (see Storage)

interface Series {
  id: string;
  name: string;
  totalBooks?: number;                // known size; else the number of members counts
  wikidataId?: string;                // e.g. "Q1093045", when detected on Wikidata
  origin: "manual" | "openlibrary" | "wikidata";   // a user edit sets "manual"
  createdAt: string;
}

interface SeriesMember {              // one book's place in a series; linked per work
  id: string;
  seriesId: string;
  workId?: string;                    // set when the book is in the library
  title: string;                      // shown for books not owned; kept if the work is removed
  authorName?: string;
  position?: number;                  // decimals allowed for novellas (3.5); unnumbered sorts last
  olWorkId?: string; wikidataId?: string;   // used to link the member when the book is added
  origin: "manual" | "openlibrary" | "wikidata";
  addedAt: string;
}

interface CoverPhoto {                // a photo the reader took or picked (see Cover photos)
  id: string;
  editionId: string;
  dataUrl: string;                    // JPEG data URL, 2:3, at most 600 × 900
  width: number; height: number;
  createdAt: string;
}

type EditableField = "title" | "subtitle" | "isbn13" | "isbn10" | "publisher" | "publishYear"
  | "pageCount" | "language" | "format" | "coverUrl";
```

**Effective values:** the app always reads `overrides[field] ?? sourceValue`. A refresh from the source updates source values and `fetchedAt` but never touches `overrides`.

**Deduplication:** works, editions and authors are unique by `sourceRef`. Adding an edition whose work or authors already exist reuses those records.

**Deletion:** removing a library entry deletes its reads, sessions, notes and list items. Works, editions and authors without any library entry may be garbage-collected.

**Local copy and overrides:** when the user adds a book, the app saves its own copy of the catalog data. The user can then edit any field, such as a wrong year, a missing page count or a better cover. Edits are stored as local overrides on top of the source data, so refreshing from the source never wipes them out.

**Gaps:** if an edition has no page count or cover, the app falls back to the work's typical page count or another edition's cover, and marks the value as borrowed so the user can correct it.

**Manual entry:** creates the same records with source "manual". Title and author are required. ISBN, page count, language, publisher, year and a cover (a URL or a photo, see Cover photos) are optional.

**Categories:** the app keeps its own categories. Open Library subjects are only offered as suggestions, since they are noisy and often missing for Danish books.

## Library and lists

**Core flow:** search the catalog, pick a book (edition), and add it to my personal library.

**Statuses:** every book in the library has one reading status: **to read**, **currently reading**, **finished** or **DNF** (did not finish). DNF books go into their own DNF pile, and the app remembers the page I stopped at.

**Owned:** separate from the reading status, every book has an **owned** flag: "I own this book". It combines with any status, so a book can be owned and to read, reading, finished or DNF. The format of my copy is the edition's `format` (hardcover, paperback, e-book, audiobook, other), edited as an override so a refresh from Open Library keeps it. The flag is set when adding a book (Add and manual entry, default off) and on the book page under "My copy". Library has an **Owned** chip next to the status chips that combines with them: Owned + To read is the shelf of books I own but haven't read (`?owned=1&status=to_read`). Owned books show an "Owned" badge. Older backups without the field restore as not owned; the library CSV has an Owned column.

**Series:** see [Series](#series). A book's series is set on the work, so every edition I own counts toward it.

**Lists:** I can create my own named lists (for example "Summer 2027" or "Danish classics") and put books in them. A book can be in several lists. Lists are separate from status and from categories.

### Adding a book

1. User searches; results are works (cover, title, authors, first year, edition count).
2. User picks a work, then picks their edition from the work's editions. Editions in the user's preferred languages (default `dan`, `eng`) are listed first, then by publish year descending. A "Can't find my edition" option creates a manual edition under that work.
3. User chooses the initial status (default `to_read`); for "Currently reading", an optional "Already on page" (blank = not asked, see "Pages read before adding"), whether they own it (with the format of their copy, prefilled from the edition), and optionally lists and categories.
4. App stores Work, Authors, Edition and LibraryEntry. If the edition lacks `pageCount`, copy the work's `medianPageCount` and set `borrowed.pageCount = true`; same for the cover, taking the first edition of the work with a cover.
5. Adding an edition already in the library opens the existing entry instead.

### Barcode scanning

The fastest way to add a book is to scan the EAN-13 barcode on its back. That barcode *is* the ISBN-13 of the exact edition, which is what Readhound tracks.

- **Entry point.** A "Scan" button next to the Find a book box at the top of Library opens the scanner dialog (`/library?scan=1`, `src/ui/scan/ScanDialog.tsx`). Back or Escape closes it.
- **Reader** (`src/ui/scan/detector.ts`). The browser's own `BarcodeDetector` when it supports `ean_13` (Chrome on Android, macOS); otherwise the `barcode-detector` ponyfill (ZXing-C++ WebAssembly, `zxing-wasm` 3.1.7). The ~950 kB `.wasm` file is bundled with the app (Vite `?url` import, not precached) and loads only when a scan starts; nothing comes from a CDN. Formats: `ean_13`, `upc_a`.
- **Camera** (`src/ui/scan/camera.ts`). A sharp picture is what makes or breaks a scan. `getUserMedia` asks for the back camera at up to 1920×1080. Then, where the track's capabilities allow: continuous autofocus and exposure, a starting zoom of 2× (so the book can be held 15–25 cm away, outside the camera's close-focus limit, and still fill the box) with a zoom slider, a Light (torch) toggle, and tap-to-focus (single-shot focus, on the tapped point where `pointsOfInterest` is supported). Browsers that lack a capability skip it silently (iOS Safari offers few of them).
- **Reading.** Every 150 ms a frame is read, alternating between the region under the guide box (a 2:1 box, cropped from the video at full resolution onto a canvas, 10% margin; `guideRegion` maps it through `object-fit: cover`) and the whole frame (for a barcode held off-centre). A hit stops the stream and vibrates briefly.
- **Help.** After 5 s without a read, tips appear: hold the phone 15–20 cm away, keep the book flat without glare, use the light, or take a photo. "Take a photo instead" is always offered under the camera: the phone's camera app autofocuses on a still, which is the most reliable route on iPhones. A photo is read at full size, then at 1600 and 1000 px on the long side if nothing was found.
- **What counts as an ISBN** (`isbnFromBarcode` in `src/sources/isbn.ts`): the first 13 digits must start with 978 or 979 and pass the checksum. Any other barcode (shop sticker, ISSN 977…) shows "That barcode is not an ISBN" and scanning continues. A joined-on 5-digit price add-on is ignored.
- **Fallbacks.** Camera denied → explains how to allow it; no camera or the camera failed → "Take a photo of the barcode"; no reader at all → typing only. Typing the ISBN is always available at the bottom of the dialog (ISBN-10 or 13, hyphens allowed, checksum checked).
- **Lookup** (`/add/isbn/:isbn`, `IsbnLookupScreen`). `SourceRegistry.lookupIsbn` asks each source in order (Open Library `/isbn/{isbn}.json` today). Found → step 3 of *Adding a book* (`/add`) with that edition, so genre chips, the owned toggle and the cover photo offer (when there is no cover) work as usual. Not found → manual entry with the ISBN filled in and a note that Open Library doesn't know it; for Nordic registration groups the language is prefilled too (`languageFromIsbn`: 978-87 `dan`, 82 `nor`, 91 `swe`). Offline or Open Library error → a message with Add manually (and Try again on error).
- **Tests.** Unit tests for the ISBN helpers and the typed/not-found flows; a Playwright test feeds Chromium's fake camera a generated Y4M video of a real EAN-13 barcode, so the ZXing wasm path is exercised end to end.

### Status transitions

| From | To | Side effects |
| --- | --- | --- |
| (new) | to\_read | none |
| (new) | reading | create Read with `startedOn = today` |
| (new) | finished | create Read with `startedOn` and `endedOn` asked from user (default today), `outcome = finished` |
| to\_read | reading | create Read, `startedOn = today` |
| reading | finished | close current Read: `endedOn = today`, `outcome = finished`; if last session's `toPage < pageCount`, add a session up to `pageCount` |
| reading | dnf | close current Read: `outcome = dnf`, `stoppedAtPage` = last session's `toPage` (user can edit) |
| reading | to\_read | delete the open Read only if it has no sessions; otherwise ask the user to mark it DNF |
| finished or dnf | reading | create a new Read (reread or retry); previous reads stay |
| finished or dnf | to\_read | allowed; no read changes |

At most one open Read per entry. The **DNF pile** is the view of entries with `status = dnf`. All dates in these transitions can be edited afterwards.

## Goodreads import

Profile › Data › Import › **Import from Goodreads** (`/import/goodreads`, `GoodreadsImportScreen`) reads the standard Goodreads export, `goodreads_library_export.csv` (goodreads.com → My Books → Import and export → Export Library). It adds to the library; nothing is replaced. Code: `src/domain/goodreads.ts` (parsing and mapping, pure), `src/db/goodreadsImport.ts` (duplicates, Open Library matching, writing), `parseCsv` in `src/domain/csv.ts`. Sample file: `src/domain/__fixtures__/goodreads_library_export.csv`.

**File.** RFC 4180 CSV with a header row; `Title`, `Author` and `Exclusive Shelf` are required, otherwise the file is refused with how-to-export help. Rows without a title are skipped and counted.

**Mapping.**

| Goodreads column | Readhound |
| --- | --- |
| Title | Title; a trailing `(Series, #2)` is split off as the series label |
| Author, Additional Authors | Authors, in order |
| ISBN, ISBN13 | ISBNs; the `="…"` spreadsheet quoting is stripped and checksums checked |
| Exclusive Shelf | `to-read` → to read, `currently-reading` → reading, `read` → finished; DNF-like names (`dnf`, `did-not-finish`, `abandoned`, `gave-up`, `unfinished`, …) → DNF; any other exclusive shelf → to read plus a list of that name |
| Bookshelves | Owned-like shelves (`owned`, `own`, `my-library`, …) → owned; `favorites`/`favourites` → favourite; a shelf that names one of the 31 genres (by name or alias, e.g. `krimi`, `science-fiction`) → that genre category; every other shelf → a list ("summer-2026" → "Summer 2026"), reusing a list with the same name in any case |
| My Rating | Rating 1–5; 0 means unrated |
| Owned Copies | Owned when above 0 |
| Binding | Format: Kindle/ebook → e-book, Audible/audio → audiobook, hardcover, paperback (mass market too), else other |
| Number of Pages, Publisher, Year Published | Edition details for manual books; on a matched edition the page count fills a gap and the binding becomes a format override |
| Original Publication Year | Work's first publish year when missing or earlier |
| Date Added | Entry `addedAt` (local noon of that day) |
| Date Read, Read Count, Date Started (if present) | Reads, below |
| My Review | A note "My Goodreads review:" plus the text (`<br/>` → line breaks, tags stripped) |
| Private Notes | A note |

**Reads.** Goodreads exports only the last date a book was finished, so:
- Finished: `max(1, Read Count)` finished reads. The last ends on Date Read (or Date Added when empty); earlier rereads end on Date Added. Each starts on its end date unless the file has Date Started.
- Currently reading: an open read from Date Added (or Date Started); with a Date Read there is also one earlier finished read.
- DNF: one DNF read from Date Added to Date Read (or Date Added).
- To read: reads only when Date Read or Read Count says the book was read before.

Reads with a made-up start get `Read.startUnknown = true`. They count as books and pages read (pages on the end date, as for any finished read without sessions), but time to finish, the fastest read in Year in review, wait before starting and the Speed reader achievement skip them.

**Flow.**
1. Pick the file. The preview shows books in the file, how many will be imported, a chip per status, finished reads and rereads, rated, owned, reviews, and the shelves that become lists, with a note on reread dates.
2. **Duplicates:** a row is skipped when the library has the same ISBN (ISBN-10 compared as ISBN-13) or the same main title (before `:` or `(`, diacritics folded) and first author's surname, or when it repeats an earlier row. The skipped books are listed with links.
3. **Match books on Open Library** (on by default, off and disabled offline): ISBN-13, then ISBN-10 lookup; then a title + author search, accepting a hit only when the main titles and the first author's surname agree, and choosing among the work's editions the one with the same publish year, page count (±5), format and publisher (score ≥ 3), else the usual one-tap pick. An edition already in the library counts as existing. Not found or a failed lookup → a manual book from the Goodreads details. The preview estimates the time at about 3 requests per book at 1 request a second.
4. **Import** one book at a time with a progress bar, the current title and **Stop** (books already imported stay). Leaving the screen stops it too.
5. **Series:** detection runs for the imported works only (when online); books it can't place go into the series named in their Goodreads title. **Skip** jumps to the Goodreads labels.
6. **Done:** imported, matched, added by hand, already there, failed lookups, books placed in a series, any failures with the reason; Open library, **Suggest genres** (the `/genres/suggest` backfill, when books lack a genre) and Import another file.

Achievement toasts hold back during the import; afterwards more than 3 new unlocks show as one "N new achievements" toast. The confetti and barking beagle play once when the import finishes, never per book.

## Cover photos

When a book has no cover in the catalog, or a bad one, the reader can take a photo of their copy or pick an image.

- **Where:** the book page has "Add cover photo" (no cover) or "Change cover" under the title. It opens a panel with **Take photo** (`<input type="file" accept="image/*" capture="environment">`, the back camera on phones), **Choose image** (the same without `capture`) and, when a photo is set, **Remove photo**. Manual entry offers the same buttons next to the cover URL field, and the Add screen offers them when the found edition and its work have no cover.
- **Crop step:** a dialog shows the photo behind a 2:3 frame. Drag (or the arrow keys) moves it, pinch, the slider or the mouse wheel zooms (1× to 4×), and Turn rotates by quarter turns. The crop always keeps the 2:3 shape and stays inside the photo. Crop maths are pure functions in `domain/covers.ts`; drawing is in `ui/covers/image.ts`.
- **Output:** the crop is drawn to a canvas at most 600 × 900 (never scaled up) and saved as a JPEG data URL at quality 0.85, again at 0.7 if it is over about 300 KB. Browsers apply the photo's EXIF orientation when decoding.
- **Storage:** photos live in their own `covers` table (Dexie version 3, indexed by `editionId`), one per edition, so library and stats queries don't load image data. The edition's `coverUrl` **override** is set to `readhound-cover:<coverId>`; `BookCover` resolves such references from the table with a live query, everywhere covers are shown. The source cover stays untouched, so a refresh from Open Library keeps the photo, and **Remove photo** deletes the row and the override, bringing the source cover (or the placeholder) back. Typing a cover URL in Edit details replaces the photo. Pruning orphaned editions deletes their photos.
- **Backups:** the `covers` table is part of the JSON backup, which is now **format version 3**. Version 1 and 2 files still import, with no photos. Only image data URLs (`data:image/jpeg|png|webp;base64,`) are accepted.

## Quotes from page photos

Instead of typing a quote, the reader photographs the page, frames the passage and the app turns it into text. Saved quotes are the existing `Note` records with `kind: 'quote'` (and an optional page), so they show in the book's quote library and are already part of backups: **no schema or backup format change**.

- **Where:** in the book page's Quotes section (and, as compact buttons, in the quote library), a "Quote from a photo" card with **Photo of page** (`capture="environment"`, the back camera on phones) and **Choose image**. Dialogs are rendered in a portal on `document.body`, because themed surfaces with backdrop blur would otherwise trap a `position: fixed` dialog.
- **Frame step:** the whole photo is shown fitted into the view, with a free-form selection box (no fixed shape, unlike covers). Corners and edges resize it, dragging inside moves it, dragging outside pans the zoomed photo; pinch, the slider or the mouse wheel zooms 1× to 6× towards the fingers or pointer; Turn rotates by quarter turns; arrow keys move the box and Shift with arrow keys resizes it. The box starts on most of the photo (8 % inset), stays inside the photo and is at least 32 screen pixels on each side. Pure maths in `domain/pageCrop.ts` (view fitting, screen ↔ image mapping, hit testing, drag), canvas UI in `ui/quotes/PageCropper.tsx`.
- **Preparing the image:** the selection is drawn at full resolution, scaled up to about 1600 px wide (at most 2.5×) when small and down to 3000 px on the long side when large, converted to grey and levels-stretched (2nd–98th percentile to black–white) so print on cream or yellowed paper reads cleanly (`ui/quotes/pageImage.ts`).
- **Text recognition:** on the device only, with **Tesseract.js 7** (LSTM engine, automatic page segmentation), loaded lazily on the first **Read text**. Nothing goes to a server. The worker, the WebAssembly core (LSTM-only builds for plain, SIMD and relaxed-SIMD CPUs; the worker picks one) and the **English and Danish `best_int` models** are served by the app itself under `<base>ocr/` (Vite plugin in `scripts/ocrAssets.ts` serves them in dev and emits them at build). They are about 7 MB on first use (core ~3.9 MB, eng 2.9 MB, dan 1.8 MB), are **not precached**, and are kept by a CacheFirst service worker cache (`readhound-ocr`) plus Tesseract's own IndexedDB model cache, so later use works offline.
- **Language:** the edition's language picks the model (`dan`, and Norwegian `nor`/`nob`/`nno`, use Danish, which also reads æ, ø and å; everything else English). The review step has a Text language select that reads the passage again with the other model.
- **Tidying the text** (`cleanOcrText` in `domain/ocr.ts`): wrapped lines in a paragraph are joined with spaces; words hyphenated at a line end are joined (`frem-␤med` → `fremmed`), keeping the hyphen before a capital (`Jean-␤Paul`); soft hyphens are removed; blank lines keep paragraphs apart; stray spaces before punctuation go. Danish quotation marks (» «) and spaced dashes and ellipses are left as they are.
- **Review step:** shows the framed passage as an image above an editable text box, the page (prefilled with the current page while the book is being read), the language select, and "Adjust the frame". A hint appears when nothing was found or the mean word confidence is below 70. **Save quote** adds the note; the photo itself is never stored.
- **Zico reads them back:** the Home buddy's quote turns also draw from the reader's own saved quotes (setting `buddyQuotes.saved`, default on; Profile > Look > Zico's book quotes has a "Read out quotes I've saved" switch next to the classic-book one, with a count or a hint when there are none). `savedQuotes()` in `domain/quotes.ts` turns quote notes on books still in the library into `{id: 'saved:<note id>', entryId, text, page, title, author}`; `savedQuoteText()` drops simple markdown marks and quotation marks wrapping the whole text, keeps line breaks, and cuts at a word near 280 characters with an ellipsis. With classic quotes on too, a quote turn goes to a saved quote with chance `min(0.5, n / 8)` for n saved quotes (`pickBuddyQuote()`), so a handful of saved quotes doesn't come round every other minute; with only one kind on, that kind is used. Both kinds share the `buddyQuoteHistory` no-repeat list. The bubble says "From your saved quotes", the quote, "— Author, Title · page N", and offers Another and Quote library (`/book/<entry id>/quotes?quote=<note id>`, which scrolls to that quote and rings it). The demo library has a few saved quotes.

## Quote library

Each book's quotes have their own screen, `/book/<entry id>/quotes`, so a book with many quotes doesn't grow an ever longer book page.

- **Book page:** a Quotes section with a card linking to the library ("Quote library · N quotes", a two-line peek at the latest quote saved, or a short hint when there are none) above the Quote from a photo card. A quote saved there shows "Quote saved to your quote library." with a link. The Notes section below lists only plain notes (`kind: 'note'`); its form keeps the Note/Quote type select, and a typed quote goes to the library.
- **Library screen** (`ui/screens/QuoteLibraryScreen.tsx`): header with cover, "Quote library", title (links to the book), author and count; compact **Photo of page**, **Choose image** and **Type a quote** buttons; a search box; Book order (by page, quotes without a page last) or Newest first; and one card per quote with the text, "Page N · Saved <date>", and Copy, Edit (text and page) and Delete (inline confirm). Cards sit in a `tint-cycle` list so the bookshop tints and journal washi tape apply. Search, order and the quote to scroll to live in the URL (`?q=`, `?order=newest`, `?quote=<note id>`).
- **Search** (`domain/quoteLibrary.ts`): every word must appear in the quote, folded like library search (case, accents, æ/ø/å as ae/o/a); a bare number also matches the page, and `p. 12`, `p12` or `page 12` searches by page only. Hits are marked with `<mark class="quote-hit">` (a yellow highlighter, the journal's own marker colour); `matchRanges()` folds character by character to map hits back to the original text.
- **Demo:** Pride and Prejudice (public domain) holds 11 quotes, enough to try search and order.

## Series

Series tracking shows how far I am through a series, which book comes next, and the books of the series I don't own yet.

**Data:** a `Series` and its `SeriesMember` rows (see Schema), in the tables `series` (`id, name, wikidataId`) and `seriesMembers` (`id, seriesId, workId, olWorkId, wikidataId`), added in Dexie schema version 2. A member is either a work in the library or a title only (a gap). Adding a book from Open Library links any gap with the same `olWorkId` to the new work. Removing a book leaves its member as a gap. A work can be in several series (e.g. a sub-series).

**Manual editing:** the book screen has a Series section to add the book to an existing or new series with a number, renumber it, or remove it. The series screen edits the name and total, renumbers, adds a book not owned (title, author, number), removes members and deletes the series (books stay). Any user edit sets `origin = "manual"`, and detection never overwrites manual numbers, names or totals.

**Detection** (`src/sources/series/`):

1. **Wikidata first.** One SPARQL GET to `https://query.wikidata.org/sparql?format=json&query=…` finds the item whose Open Library ID (P648) is the work's OLID, or an edition item with that OLID and its work (P629), or, because many Wikidata books have no Open Library ID, an item whose label (en, da or mul, straight or curly apostrophe) is the work's or edition's title and whose author (P50) has a label matching one of the book's authors. It returns each series (P179 "part of the series") with this book's ordinal (qualifier P1545), the series' number of parts (P2635) and every other member of the series with its ordinal, label (Danish, then English), author (P50) and Open Library work ID. Edition items (P31 Q3331189) are left out. No key and no custom headers are needed, so the browser makes a simple CORS request; responses are cached 30 days and throttled to 2 per second.
2. **Open Library fallback.** If Wikidata knows nothing or fails, the edition's free-text `series` field is used; when that edition has none (most don't: only 11 of 34 editions of Assassin's Apprentice do), the labels of all the work's editions are grouped by folded name and the most common series and number win (`mostCommonSeries`). Labels are parsed with `parseSeriesLabel`, e.g. "Farseer Trilogy (1)", "Harry Potter, #1", "A Song of Ice and Fire #1", "Discworld -- 3", "Millennium ; 1", "(Afdeling Q ; bd. 2)", "Earthsea, book 2"; numbers of 1000 or more are treated as years, not positions.
3. **Offered, not forced.** The book screen shows "Part of a series?" with each candidate, one tap to add it and "Not this" (stored in the setting `seriesSuggestionsDismissed`). Applying a candidate finds or creates the series (matched by Wikidata ID or folded name), places the book and adds the other members as gaps or links them to owned works. Library > Series has "Find series for my library", which applies the best candidate for every Open Library book without a series and reports how many it found.

**Screens:**

- **Library > Series** (`/series`): every series with "4 of 7 read", "5 of 7 in your library" and a cover strip in order. Books not owned are faded with a dashed outline.
- **Series** (`/series/:id`): the books in order with their number, cover and state (Read, Reading, DNF, To read, Not in library), "Next in series" on the next one, and "Find it" for gaps (the Open Library work page when its ID is known, otherwise a search for title and author).
- **Library filter:** "All series" or one series.
- **Home:** "Next in series" lists up to three series continued in the last 120 days, most recent first, with one tap to start reading an owned book or to find a missing one.

**Rules** (`src/domain/series.ts`): order by position, then unnumbered members by title. A book counts as read if any of its reads finished, so a reread in progress still counts. Total is `max(totalBooks, members)`. A series is complete when it has at least two books and all are read. The next book is the first unread member after the furthest one read (or the first unread one before it), and none while that book is being read or before any book is finished. `nextInSeries` and `preferredNextWorks` give recommendations the works (by `workId` or `olWorkId`) to rank first; the For you ranking uses them (see Recommendations).

**Backup:** the backup format moves to version 2 with `series` and `seriesMembers`; version 1 files still import with no series. The library CSV has a Series column ("Afdeling Q #2").

## Reading tracking

**Progress:** tracked in pages against the edition I own. Because many stats depend on when and how much I read, progress is logged as **reading sessions**: a date (and time), a start page and an end page, and optionally the minutes spent. Updating "current page" simply creates a session behind the scenes.

**Reads:** a book can be read more than once. Each read has its own start date, end date, sessions and outcome (finished or DNF), so rereads count separately.

**Notes:** attach to the edition, optionally tied to a page. Format still open.

**Ratings:** needed for the ratings stats. Scale still open.

### Logging progress

- The "currently reading" screen has a quick "I'm on page N" input (also accepting a percentage, converted with the effective page count). Submitting creates a ReadingSession with `fromPage` = previous `toPage` (or 0), `toPage = N`, `startedAt = now`.
- A full session form allows date, start time, duration, and from/to pages, for logging past reading.
- An optional reading timer: start and stop, then ask for the page reached; it fills `durationMinutes`.
- Validation: `0 ≤ fromPage < toPage ≤ pageCount` (when known); `toPage` lower than the previous session is rejected with a hint to edit that session instead. Sessions can be edited and deleted.
- If `toPage` reaches the page count, prompt "Mark as finished?".

### Pages read before adding

A book is often added while it is already partway read. Those pages must not count as read on the day they are logged (they would fill the weekly goal, streak weeks, pages per day and so on).

- `Read.startPage` is the page the reader was already on when the read began in the app. Progress starts there (`currentPage = max(startPage, last toPage)`), sessions may not start before it (`before_start` error), and its pages are counted on no date. `undefined` means not asked yet; `0` means started from the beginning.
- Set on the add step ("Already on page", optional, for an initial "Currently reading").
- Otherwise the first "I'm on page N" of an open read with no sessions and no `startPage` asks "Did you read all N pages just now?": **Yes, count them** (normal session from 0), **No, I'd read them before** (`startPage = N`, no session), or **Some of each** (asks the page before, sets `startPage`, logs the rest as a session). The full session form doesn't ask: it is dated by the user.
- Existing data: in Reading history, a read's first session logged on the read's start date offers **Read before adding**, which (after a confirm) deletes that session and sets `startPage` to its `toPage`.
- Finishing a read with a `startPage` and no sessions adds a final session from `startPage` to the page count; a finished read without sessions counts `pageCount − startPage` on `endedOn`. DNF without sessions stops at `startPage`.
- Reads with `startPage > 0` started before `startedOn`, so like `startUnknown` reads they are left out of time to finish, the fastest read, wait before starting and Speed reader. No backup format change: the field is optional.

## Statistics

Statistics are the heart of the app. All of the following are in scope.

**Totals and goals**

- Books and pages read this year, all time and per month
- Pages read today, this week, this month and this year, from Home (see "Pages read" below)
- A yearly reading goal with a pace line ("3 books ahead of schedule")
- Zico's Wrapped (the year in review): a story of the reading year told by Zico, with a shareable card, offered on Home each December

**Reading habits** (from reading sessions)

- Reading streaks, and a calendar heatmap of reading days
- Pages per day, and favourite day of the week or time of day to read
- Reading speed in pages per hour, and a finish-date forecast for the current book
- Time to finish each book, and fastest and slowest reads

**What I read**

- Genres and categories over time
- Top authors, and authors new to me vs. returning
- Languages read, originals vs. translations, Danish vs. English
- Publication decades, from classics to new releases
- Book length distribution
- Fiction vs. non-fiction balance

**My library**

- To-read pile size and how long books wait before I start them
- Started vs. finished, the DNF pile, and where I tend to stop reading
- Rereads and most-read authors

**Fun extras**

- Total pages as a stack height compared with landmarks
- A map of where my authors come from
- Ratings vs. book length, and ratings by genre
- Achievements: tiered medals, one-off specials and reader levels (see Achievements)

**Data each stat needs:** most come from catalog data (pages, authors, subjects, year, language) plus my statuses, reads and sessions. Fiction vs. non-fiction and genres rely on my own categories, with Open Library subjects as suggestions. Author country is not in Open Library and needs another source (see open questions).

### Pages read

A quick answer to "how much have I read lately?", across all books.

- **Home:** a Pages read card under the weekly goal card (hidden while the library is empty) shows four numbers: Today, Week, Month, Year. Each opens the Pages read screen on that period; the card title opens it on Today.
- **Screen** (`/stats/pages?period=today|week|month|year`, unknown values fall back to `today`): four tiles, each with the pages of the period and of the period just before it (yesterday, last week, last month, last year). The selected tile shows, below, pages per day (week, month) or per month (year) as a bar chart with a table alternative, and "From these books": every book with pages in the period, most pages first, with a bar relative to the top book and a link to the book. Today, and a period with no pages, has no chart.
- **Periods:** today is the local date; weeks run Monday to Sunday, like the weekly goal; months and years are calendar months and years. Pages follow the counting rules below (sessions by the local date of `startedAt`, finished reads without sessions on `endedOn`), so pages read before a book was added (`Read.startPage`) count on no day, and the books add up to the period's total. Logic: `pageWindows`, `pagesOverRange`, `pagesByBook` in `src/domain/stats/pageTotals.ts`.

### Book world map

The reader's library as a hand-drawn island where every finished book is a place, at `/map` (`src/ui/screens/WorldMapScreen.tsx`; layout `buildWorldMap()` in `src/domain/worldMap.ts`, art in `src/ui/worldMap/`). The island grows upwards as the reader finishes books.

- **Places:** one per library entry with at least one finished read, ordered by the first `endedOn` (ties: `addedAt`, then id). Rereads keep the place where it was founded and add a pennant with the number of finishes; favourites get a star; books of 500+ pages build a larger place and books under 200 pages a smaller one. DNF and To read books are not on the map.
- **Kind of place** from the book's first genre category that maps to one of the 31 genres (`genreForCategory`): castle (fantasy, classics, historical, history, drama), tower (science fiction, science, philosophy, psychology), city (literary, crime, thriller, true crime, business, politics), harbour (travel, romance, short stories), village (biography, children's, YA, humour, self-help, food, health), temple (poetry, religion, art, graphic novels), forest (nature, horror). A book without a genre gets a kind picked from a hash of its entry id, so it never changes.
- **Road:** starts at Zico's home village at the bottom and snakes through the places three to a row (left to right, then right to left on the row above), smoothed with Catmull-Rom curves. Only finished books are on the road. A year marker sits on the road before each year's first place.
- **Checkpoint and next place:** the newest place is the checkpoint (the home village before any book is finished). The next finished book will be founded in the slot after it (`next`), which stays hidden in the fog: books being read have no building on the map. When a book is finished it becomes a place in that slot and the checkpoint moves on.
- **Journey:** the book that moves Zico is the one being read (status Reading, open read) with the latest logged session (else the read's start; ties by read id). Progress is that read's current page (last session's `toPage`, else `startPage`) over the page count, capped at 96 % so he never arrives before the book is finished; no page count means 0. The leg is a Catmull-Rom curve from a departure point beside the checkpoint's building (on the side facing the next place) to the hidden next place, measured by arc length, and Zico stands at the share of its length equal to the progress. At 0 he camps at the departure point (tent and fire); otherwise the way he has come is drawn as a dashed trail with small camp marks where earlier reading days of that read ended (days less than 8 % of the leg apart count as one).
- **Fog of war:** everything except clear patches is covered in billowing fog (SVG turbulence masked by radial clearings): around the home village, each place, the middle of each road segment, every tenth of the leg already travelled and Zico himself. Logging pages moves him into the fog and clears more of it. The top of the map reads "Unread lands" with a compass.
- **Events:** seeded by hashes of the read id, never stored. On the road: for each tenth of the leg (at 0.05, 0.15, …) from 20 % up to the progress, a 25 % chance of an encounter (14 stories, `t.screens.worldMap.events.travel`). By the campfire: at each earlier reading day's camp from 20 %, a 20 % chance of a story (10 stories, `events.camp`), keyed by the day. While camping at the checkpoint before any pages are logged, a 60 % chance of one campfire story keyed by the checkpoint. Only the latest 5 are shown. Reading on never changes what already happened. Each event is a marker on the map (focusable, tap to select) and an item in the "On this journey" list below it, latest first; the latest is selected by default.
- **Zico** stands at his place on the leg, facing the way he is going. When the map opens he walks the stretch he has travelled (Motion, not with reduced motion). At night (00:00–06:00) he lies asleep there; in December he wears his Santa hat.
- **Deterministic:** positions jitter by hashes of entry ids, and the coast and scenery (trees, pines, hills, grass, rocks, flowers) by hashes seeded with the first place's id, so the same library always draws the same map whatever order records come in, and finishing a book never moves earlier places (rows are counted from the bottom). The coast is seeded by the first place's id (the driving read's entry before any book is finished); out by the coast the scenery sometimes includes lakes and mountain ranges.
- **Theme:** every colour is a token: sea, land, road and trees are fixed hues mixed into the theme's `--card` (`--map-*` in `src/index.css`), outlines mix `--foreground`, and each kind of place is painted in one of `--chart-1..5`. An SVG turbulence filter gives the lines a hand-drawn wobble.
- **Screen:** status line ("Zico is N% of the way to the next place, as far as you are through …", or camping at the checkpoint, waiting for pages to be logged or for a book to be started), the map (each place is a link to its book, its label the title, kind and finish date), the "On this journey" event list, and a legend with every kind, its genres and its count, plus notes on hidden current reads, rereads and books without a genre. A blank map (no finished book and no book being read) shows an empty state.
- **Entry points:** a Home card under Next in series with a preview of the map around Zico and the number of places (hidden while the map is blank), and a "Book world map" button at the top of Stats.

### Zico's Wrapped

The year in review, told as a story at `/stats/year/:year` (`src/ui/wrapped/WrappedScreen.tsx`, data from `wrapped()` in `src/domain/stats/wrapped.ts`). Full-screen slides with progress bars at the top; tap the right two thirds (or swipe left, press →, or Next) for the next slide and the left third (swipe right, ←, Previous) to go back; Escape or ✕ closes to Stats. Each slide glows in one of the theme's chart colours (`--chart-1`…`--chart-5`) over the theme background, uses the theme's title font, and has Zico at the bottom (BuddyArt in his current look, so Santa hat and pyjamas apply) with a speech bubble about that slide. Content rises in with a stagger, numbers count up, the month bars grow and the covers fan out; with reduced motion everything only fades.

Slides, each shown only when the year has data for it:

| Slide | Content |
| --- | --- |
| Intro | the year, big |
| Books | finished reads (rereads noted), covers of the last seven fanned out; Zico compares with the year before |
| Pages | pages read and reading days; the pages stacked as paper (0.1 mm a page) against the landmarks used by the stack stat |
| Months | pages per month as 12 bars, the busiest month named and highlighted, the biggest single day |
| Reader type | early bird (05–11), daytime reader (11–17), evening reader (17–22) or night owl (22–05) by the hour logged pages started, with its share, and the favourite weekday |
| Top genre / Top author | the winner big, places 2–5 below; new authors met this year |
| Longest and shortest, Fastest and favourite, Streak, First and last | as in the year in review |
| Quote | a saved quote (Note kind `quote`) saved in the year or on a book finished in it: the one on the best-rated book, the newest on a tie. Zico "reads it out"; the count of such quotes is shown |
| Outro | four headline tiles, Share my Wrapped, Watch again; a confetti burst |

**Share card**: `renderWrappedImage()` in `src/ui/wrapped/shareImage.ts` draws a 1080 × 1350 PNG on a canvas: dark background with glows in the theme's chart colours, Zico drawn from his on-screen SVG, the year, books/pages/reading days/streak, top genre and author, reader type and the quote (two lines at most). Shared through the phone's share sheet where available, otherwise downloaded as `readhound-wrapped-<year>.png`.

**Home**: all of December (local date), when the current year has a finished book, a Zico's Wrapped card sits under Zico on Home and opens this year's story.

### Counting rules

These rules apply to every stat so the numbers agree with each other.

- **Book read:** a Read with `outcome = finished`. It counts in the period containing `endedOn`. Rereads count again; "unique books" counts distinct works.
- **Pages read:** the sum of `pagesRead` over sessions, assigned to the local date of `startedAt`. This includes pages from DNF reads. A finished read with no sessions counts its effective page count (less `startPage`) on `endedOn`. Pages before a read's `startPage` count on no date.
- **Reading day:** a local calendar date with at least one session.
- **Attribute stats** (genre, author, language, decade, length) are computed over finished reads in the selected period, by default. A toggle includes DNF reads.
- **Time zone:** the user's device time zone, captured per session so travel doesn't move past days.
- Every stat screen has a period filter: this year (default), last year, any year, last 12 months, all time, custom range.

### Stat definitions

| Stat | Definition | Display |
| --- | --- | --- |
| Books read | count of finished reads in period | number, plus bar chart per month |
| Pages read | sum of pages in period | number, plus bar chart per month |
| Goal pace | expected = target × (days elapsed ÷ days in year); ahead/behind = actual − expected | progress bar with a pace marker and "N books ahead/behind" |
| Year in review (Zico's Wrapped) | per year: books, pages, top 5 authors and genres, longest and shortest book, fastest read, highest rated, streak record, first and last book; plus the extras in [Zico's Wrapped](#zicos-wrapped) | a full-screen story of slides, exportable as an image |
| Current streak | consecutive reading days ending today or yesterday | number with flame icon |
| Longest streak | longest run of consecutive reading days ever | number with date range |
| Heatmap | pages per reading day for the last 365 days | calendar grid, 5 intensity steps |
| Pages per day | pages in period ÷ days in period; also average over reading days only | two numbers |
| Favourite day / time | pages grouped by weekday and by hour of `startedAt` | bar charts |
| Reading speed | sum of `pagesRead` ÷ sum of `durationMinutes` × 60, over sessions with a duration | pages per hour, overall and per book |
| Finish forecast | remaining pages ÷ average pages per day over the current read's last 14 days | "Finish around 12 Dec" |
| Time to finish | `endedOn − startedOn + 1` days per finished read | list sorted; fastest and slowest highlighted |
| Genres over time | share of finished reads per genre category, per month or year | stacked bar chart |
| Top authors | finished reads grouped by author | ranked list |
| New vs. returning authors | an author is new in the period if none of their works had a finished read before the period started | two numbers and share |
| Languages | finished reads grouped by edition language | donut chart |
| Originals vs. translations | translated if edition `language` differs from work `originalLanguage`; unknown if either is missing | three-way split |
| Publication decades | finished reads grouped by `floor(firstPublishYear ÷ 10) × 10` | bar chart |
| Length distribution | finished reads bucketed by page count: under 200, 200–349, 350–499, 500–749, 750+ | histogram |
| Fiction vs. non-fiction | from the `isFiction` flag on genre categories; unknown if no flagged category | split bar |
| To-read pile | count of `to_read` entries; average and longest wait = today − `addedAt` | numbers plus oldest five |
| Owned but not read | owned entries with status `to_read` and no finished read; share of all owned books, their total pages, wait = today − `addedAt`, and owned books by edition format | split bar (read or started vs. not read yet), oldest five, link to the Library filter |
| Wait before starting | for reads begun from to\_read: `startedOn − addedAt` | average and distribution |
| Started vs. finished | reads started in period vs. reads finished in period vs. DNF | three numbers |
| Where I stop | for DNF reads: `stoppedAtPage ÷ pageCount`, bucketed by 10% | histogram |
| Rereads | works with more than one finished read | list with counts |
| Stack height | total pages × 0.1 mm (configurable), compared with a list of landmarks such as the Round Tower (about 35 m) | "You've read N Round Towers" |
| Author map | finished reads grouped by author `country` | world map; authors without country listed as unknown |
| Ratings vs. length | rating against page count per finished read | scatter plot |
| Ratings by genre | average rating per genre category | bar chart |
| Achievements | tiered families and specials, see Achievements | level card, Achievements screen; unlock dates worked out from the data |

Stats are computed on demand from the stored records. If that gets slow, cache per-day aggregates (pages, minutes, sessions per date).

## Screens

Mobile-first: a bottom tab bar with four tabs. On wide screens it becomes a side bar.

| Tab | Contents |
| --- | --- |
| Home | Currently reading cards with progress bar, quick "I'm on page N" input and finish forecast; pages read today, this week, this month and this year; current streak; goal pace; active reading challenges; next in series; a peek at the book world map |
| Library | **Find a book to add** box at the top (Open Library search by text or ISBN, plus a Scan button). Typing puts `?find=` in the URL and the results replace the library list until the ✕ ("Back to my library") is pressed; a work opens at `/library/work/:workId` with the edition picker; "Add manually" at the bottom of results and on empty results. Below it: filter by status (to read, reading, finished, DNF pile), list, category, series, language; sort by added, title, author, finished date, rating; list, grid or shelf view; links to For you and Series. There is no separate Search tab: finding and adding books lives here. Old links `/search?q=…`, `/search?scan=1` and `/search/work/:id` redirect to `/library?find=…`, `/library?scan=1` and `/library/work/:id` |
| Stats | Period filter; sections matching the stat groups; a Zico's Wrapped link per year with finished books; a link to the book world map (`/map`) |
| Profile | Five sub-tabs, the open one in the URL (`/profile?tab=…`, Goals has none; unknown values fall back to Goals; `profileLink()` in `src/ui/profile/ProfileTabs.tsx`): **Goals** (achievements level card, reading challenges, yearly goal, weekly pages goal), **Books** (lists, categories + genre suggestions, book sources (Google Books key), preferred languages), **Look** (theme, Zico’s wardrobe, Zico’s book quotes, sounds), **Data** (backup and export, Goodreads import, danger zone), **About** (version, landing page link, demo mode and its demo-only switches) |

**Book detail** (from anywhere): cover, effective metadata with an edit button, status control, reads history with sessions, notes, a quotes card into the book's quote library, lists and categories, series (with detection suggestions), rating, link to Open Library.

## Achievements

Achievements gamify reading. They are worked out purely from the stats model, the yearly goals and the series (`src/domain/achievements.ts`), so imports, edits and deletes keep them right. Unlock dates are derived from the data: the date of the session, finish or rating that crossed the threshold.

- **Families**: 15 tiered achievements with bronze, silver, gold and platinum thresholds, in four groups.
  - Reading: Bookworm (books finished 5/15/30/60), Page turner (pages 1k/5k/15k/40k), Marathoner (finished books of 500+ pages 1/3/6/12), Speed reader (books finished within 7 days of starting 1/3/8/20).
  - Habits: On a roll (longest streak 7/30/60/100 days), Devoted (reading days 30/100/250/500), Goal getter (yearly goals met 1/2/3/5).
  - Variety: Explorer (genres of finished books 3/5/8/12), Globetrotter (author countries 3/6/10/20), Polyglot (languages 2/3/4/5), Time traveller (publication decades 3/5/8/10), Superfan (most books by one author 3/5/8/12).
  - Collection: Old friends (rereads 1/3/6/10), Collector (books in the library 25/50/100/250), Completionist (series with every book read 1/3/5/10, unlocked the day the last one was finished).
- **Specials**: 15 one-off achievements: First chapter, Big day (100 pages in a day), Weekend binge (250 pages over a Saturday and Sunday), Night owl (a session starting 23:00 to 04:00), Early bird (a session starting 05:00 to 07:00), Doorstopper (800+ pages finished), Short and sweet (under 150 pages), Classic (published before 1900), Hot off the press (finished in its publication year), Lost in translation (a finished book read in translation), All year round (reading in all 12 months of one year), Life is short (first DNF), Critic (10 ratings), Trilogy (complete a series of 3 or more), Back to back (finish the next book of a series right after the one before it).
- **Points and levels**: bronze 10, silver 25, gold 50, platinum 100, special 25. Levels: Puppy 0, Fetcher 100, Sniffer 300, Tracker 700, Bloodhound 1,300, Readhound 2,100.
- **Where it shows**: a level card on Home, Stats and Profile links to the Achievements screen (`/achievements`), which lists families by group with tier pips, next goal and progress, then the specials grid. Filters: All, Unlocked, Still to earn.
- **Unlock moments**: the only stored state is the setting `achievementsSeen` ({ ids, level }). A newly earned achievement or level shows a toast with a confetti burst, once. The first run on a database (and in demo mode) is silent apart from a single welcome toast summarising what is already earned. Toasts honour reduced motion.

## Reading challenges

A reading challenge is a goal the reader sets for a time window, such as "three books by Danish authors this year" or "a doorstopper this winter". It is made of one or more **tasks** and earns a **badge** when every task is done. Code: `src/domain/challenges.ts` (model, rules, progress, windows, ready-made challenges), `src/db/challenges.ts` (create, edit, tick off, delete), screens in `src/ui/screens/Challenge*.tsx` and `NewChallengeScreen.tsx`, shared UI in `src/ui/challenges/`.

- **Stored:** the `challenges` table (Dexie version 4): `{ id, name, description?, icon, colour, from?, to?, tasks[], template?, createdAt, updatedAt }`. `from`/`to` are local dates, both inclusive; either may be missing (no start, no end). Icons are 18 fixed ids (lucide art in `src/ui/challenges/badgeArt.ts`), colours 8 fixed paints, the same in every theme like the medals. Unknown icons, colours and task kinds are dropped when read (`normaliseChallenge`).
- **Tasks:** a **books** task (`{ kind: 'books', count, distinct?, label?, criteria }`) counts finished books that meet its rules; a **manual** task (`{ kind: 'manual', label, doneOn? }`) is a checklist item the reader ticks off, dated the day it was ticked. `distinct` makes a books task count different authors, genres, languages or author countries instead of books (a book counts when it brings something new). Each work counts once per task (a reread of the same book in the window does not count twice). One book can count toward several tasks.
- **Rules** (`ChallengeCriteria`, all that are set must hold; a list of values needs any one): genre categories, fiction/non-fiction (the genres' flags), edition language, author country, author, read in translation, page range, first-publication year range, owned, edition format, on a list, reread or first read (a reread is a finished read of a work finished before). A book missing the data a rule needs (no page count, no language) does not count; the challenge page says so and the reader can edit the book.
- **Progress** is worked out from the stats model each time, like achievements: only finished reads whose end date is in the window count, DNFs never. A task is done on the day its count was reached; the challenge is **complete** on the day its last task was done. States: complete, upcoming (start in the future), ended (window passed without completing; checklist items can no longer be ticked, only unticked), active. A complete challenge stays complete.
- **Windows** in the editor: This year, This season (meteorological: winter is December to February), This month, Pick dates, No end date (from today). Each fills `from`/`to`; the editor recognises a stored window again (`windowKindOf`).
- **Ready-made challenges** (`templateDraft`): A year of variety (nine one-book tasks: 600+ pages, under 200 pages, published before 1950, published last year or this year, in translation, non-fiction, own shelf, a reread, and a checklist item "A book someone recommended to you"), Read Danish authors (3, author country DK), Around the world (5 author countries), Genre hopper (6 genres), Doorstopper season (one 600+ page book this season), Classics club (4 books at least 100 years old), Lost in translation (3), Read your own shelf (5 owned, this season), Quick reads month (3 under 200 pages), and Seasonal reading (5 books, named after the current season). Picking one opens the editor prefilled; names, descriptions and task titles live in `t.challenges.templates`.
- **Custom challenges:** "Build your own" opens a blank editor: name, description, badge icon and colour (live badge preview), window, and tasks. A books task has how many, what to count, an optional title and rules added one at a time from "Add a rule" (each with its own picker: chips for genres, languages, countries and formats, a select for authors and lists, number fields for pages and years). Tasks can be reordered and removed. Saving is refused with a message when the name is empty, there are no tasks, a checklist item has no text, a count is not 1–1000, the dates are reversed, or a rule has nothing picked.
- **Screens:** `/challenges` (Going on, Coming up, Badges earned, Ended), `/challenges/new` (Build your own + ready-made list), `/challenges/create?template=…`, `/challenges/:id` (badge, window, state, each task with its rules as chips, progress and the books that counted, checklist ticks, Edit, Delete with confirmation) and `/challenges/:id/edit`. A single-books-task challenge shows "1 / 3" instead of "0 of 1 done".
- **Where it shows:** a Challenges card on Home with up to three active challenges (hidden when none), a Reading challenges section in Profile › Goals, and Challenge badges at the bottom of the Achievements screen. Badges do not give achievement points.
- **Celebration:** a completed challenge gets a toast with its badge and confetti, once, in the same queue as achievement toasts (setting `challengesCelebrated`, the ids already celebrated). The first run on a database marks what is already complete as seen without a toast.
- **Backup:** the `challenges` table is in the JSON backup, **format version 4**. Older files import with no challenges.
- **Demo:** the sample library has A year of variety (this year, partly done), the current season's challenge, last summer's challenge (complete, so a badge shows) and a custom "Book club" challenge with a list rule and two checklist items, one ticked.

## Recommendations

"For you" suggests books to read next from a taste profile. Everything is worked out on the device (`src/domain/recommendations.ts`). The only network calls are ordinary Open Library searches.

**Taste profile.** Each book gets a weight:

- A rated book counts rating − 2.5, so 5 stars is +2.5 and 1 star is −1.5.
- A favourite adds 1, or counts 1.5 if it is unrated.
- An unrated finished book counts 0.5, and an unrated DNF counts −1.
- A reread adds 0.5.
- Books still to read or in progress don't count.

The weights add up per author, per subject, per decade, per length band (under 200, 200–399, 400–599, 600+ pages) and per edition language. Subjects come from two places. The reader's own genre categories count in full. Open Library work subjects count half, after tags, codes and filler such as "Fiction" are dropped.

**Candidates.** Six searches run, one at a time, through the rate-limited HTTP client:

- The three strongest liked authors: `author=<name>`.
- The three strongest liked subjects: `q=subject_key:<key>`.

All six sort by rating and ask for each work's subjects. They are cached like any search (24 hours). Logging pages or rating books re-ranks the picks without fetching again, and the searches only change when the top authors or subjects change.

**Ranking.** A weighted sum of how well a candidate fits:

- 1.2 × author fit
- subject matches (capped at 1.5)
- 0.3 × decade fit
- 0.3 × length fit
- 0.2 × language fit
- 0.2 × a small popularity term

Each part of the profile is scaled to ±1 first. The ranking leaves out:

- books already in the library, matched by Open Library work id or by title plus any author
- dismissed books
- box sets and omnibus titles
- books with no liked author or subject

**Series first:** a candidate whose Open Library work id is the next unread, not-owned book of a series in progress (`nextInSeries` in `src/domain/series.ts`) skips the liked-author/subject test, goes to the top, and doesn't count toward the per-author cap. Its reason reads "Next in <series>: book <n>".

No author gets more than two picks (series picks aside), and there are up to 12 picks in all. More signals, such as text-embedding similarity in the browser, can be added later as further terms in `scoreCandidate`.

**Reasons.** Each pick shows why it was chosen: "Because you loved <best-rated book by that author>", or "Because you like <subject>, such as <best-liked book in it>".

**Where it shows:**

- The For you screen (`/for-you`), with a "Your taste" summary of the top authors and subjects.
- The top three picks on Home, shown only when there are picks.
- A "For you" button at the top of Library.

**Actions:**

- **Add to To read** picks an edition (preferred language first, then one with a page count and a cover) and adds it with status to_read. If there is no edition, it opens the edition picker.
- **Not for me** stores the work id in the setting `recommendationsDismissed` and offers Undo. The dismissed books can be shown again from the For you screen.

**Other states.** Offline, error and "rate a few books first" states are covered. Demo mode works from the sample library's ratings and genres.

## Genres

Readhound fills in genres automatically (`src/domain/genres.ts` for the scoring, `src/db/genres.ts` for gathering and applying). Subject tags as a feature of their own are out of scope for now.

**A fixed list of 31 genres.**

- Fiction: Fantasy, Science fiction, Horror, Crime & mystery, Thriller, Romance, Historical fiction, Literary fiction, Classics, Young adult, Children's, Graphic novels & comics, Humour, Short stories, Poetry, Drama & plays.
- Non-fiction: Biography & memoir, History, Popular science, Philosophy, Psychology, Self-help, Business & economics, Politics & society, True crime, Travel, Nature & environment, Religion & spirituality, Art & design, Food & cooking, Health & fitness.

Each genre has the phrases that point to it in catalog subjects, aliases for the reader's own category names (Danish included, such as Krimi, Klassiker, Digte and Erindringer), and an Open Library subject key.

**Mapping subjects.**

- A subject maps to a genre when one of the genre's phrases appears in it as whole words. "Fiction, fantasy, epic" maps to Fantasy, and "FICTION / Thrillers / Suspense" maps to Thriller.
- Non-fiction genres never come from a subject about fiction, so "Science fiction" is not Popular science and "Denmark -- History -- Fiction" is not History.
- "History and criticism"-style subjects are ignored.
- When a list of subjects says the book is fiction, stray non-fiction matches count only 0.4.

**Evidence and weights.** Each genre is counted once per subject list. Repeats add a quarter each, up to double.

| Source | Weight |
| --- | --- |
| Subjects of the work, or of the edition being added | 1.5 |
| Subjects of the work's other editions (Open Library, up to 50 editions) | 0.5 per edition that agrees, up to 3 |
| Wikidata genre (P136) of the work, found by Open Library id or by title and author | 2 |
| Genres of other books in the same series in the library | 2 |
| Genres of the author's other books in the library | 0.75 × 2 × the share of those books with the genre |
| Learned corrections (below) | ±1 per net vote, capped at ±3 per term |
| Fiction first published before 1920 | Classics +1.5 |

**Choosing suggestions.** A genre is suggested when its score is at least 1.5 and at least 55% of the best genre's score. At most 3 are suggested. Each suggestion lists its sources, and the UI shows them, for example "Based on Wikidata and other editions."

**Mapping to categories.** A suggestion maps to the reader's own genre category whose name matches the genre's name or an alias. If there is no match, accepting it creates a genre category with the genre's name and its fiction flag.

**Learning.** A correction is remembered against the book's learning terms:

- its useful subjects (`s:<subject>`)
- its authors (`a:<author>`)

The rules for a vote:

- A genre the reader picks that wasn't suggested gets +1 on each term.
- A suggested genre the reader removes gets −1.
- Switching a genre category on or off on a book counts as a correction too.

The votes are stored in the setting `genreLearning`, which keeps up to 3,000 terms (oldest dropped first) and is part of the backup.

**Where it shows:**

- **Adding a book:** "Suggested genres" chips appear above the list and category chips and are switched on by default. The reader can switch any off. On save, chosen genres without a category get one created, and the difference between what was suggested and what was chosen is learned.
- **Book screen:** a book with no genre shows the suggestions to tap.
- **Profile › Books › Categories › Suggest genres for my library** (`/genres/suggest`): checks every book without a genre, one at a time, with progress. The reader can keep or drop each chip, then Apply or Skip per book, or Apply to all.

**Network.**

- Open Library editions use the existing client: 1 request a second in the browser, cached for 30 days.
- Wikidata uses its own client: 2 requests a second, cached for 30 days.
- Offline, suggestions use only what is on the device: stored subjects, series, author and learning.

**Feeds.**

- Accepted genres are ordinary genre categories, so all genre stats include them.
- Recommendations map genre categories to the fixed list. A genre category searches Open Library's subject for that genre ("Krimi" searches `mystery_and_detective_stories`), and it matches candidates by genre as well as by subject text.

## Danger zone

The last section of Profile › Data (`src/ui/profile/DangerZone.tsx`) deletes everything Readhound stores on this device. `clearEverything()` in `src/db/backup.ts` clears every table in the personal database: books, editions and authors, reads, sessions, notes, lists, categories, goals, series, cover photos, challenges, settings (including the last-backup time) and the Open Library and Wikidata cache.

It is deliberately hard to trigger:
1. Tap **Delete all my data…**.
2. Optionally save a backup with **Export backup**, which is offered right there.
3. Type `DELETE` (any case) to enable **Delete everything**.

**What it leaves alone:**
- **Theme:** a per-device preference kept outside the database.
- **Demo database:** in demo mode the section only says to leave demo mode first, so the sample data can never be confused with the real library. **Reset sample data** on the demo page already covers the demo database.

## Themes and animation

The user picks one of six themes in **Profile › Look**. The choice is a per-device preference stored in `localStorage` (`readhound.theme`). An inline script in `index.html` applies it before the first paint, so there is no flash. It is not part of the backup.

| Theme | Look | Light and dark |
| --- | --- | --- |
| Classic (default) | Calm stone and amber, the original look | Follows the system |
| Aurora | Violet, pink and sky-blue gradient background; frosted-glass cards; gradient titles and numbers; a floating pill tab bar on phones; Plus Jakarta Sans | Follows the system |
| Bookshop | Warm paper; Fraunces serif titles with DM Sans text; ink outlines with an offset shadow; stat tiles and Home cards cycle through peach, sage, butter and lavender | Follows the system |
| Bullet journal | Dotted-grid paper; Caveat hand-lettered titles over a highlighter swipe with Nunito text; pen-drawn uneven ink outlines; washi tape across Home cards, stat tiles and chart cards (cycling pink, mint, butter and lavender); big numbers on a highlighter stroke; bullet signifiers before chart titles; dark mode is a black notebook in gel pens | Follows the system |
| Fantasy | Enchanted parchment with gold-and-lilac edged cards; Cinzel inscribed titles with Alegreya text; gold rune stars before chart titles; dialogs glow like a spell book; will-o'-wisps drift behind the cards; small creatures of our own drawing perch on edges, clear of text (an owl on the tab bar or side bar, a dragon on the Home weekly goal card, a moon moth on the rule beside Library's Your books heading, a sprite over the Stats tiles, a dragon asleep on the bookcase); dark mode is a starry indigo night with gold buttons and glowing wisps | Follows the system |
| Midnight | Deep navy with an indigo glow; gradient-edged cards; glowing lime active tab; lime-to-cyan numbers; Space Grotesk | Always dark |

**How themes work:**
- A theme is a `data-theme` attribute on `<html>` that overrides the shadcn tokens, plus extra tokens: `--font-sans`, `--font-display`, `--page-paint`, `--surface-*`, `--title-paint`, `--number-paint`, `--primary-paint`, `--fill`, `--indicator` `--tint-1..4`, in Bullet journal `--tape-1..4`, `--marker` and `--title-marker`, and in Fantasy `--gold`, `--glow` and `--wisp-1..3`.
- Fantasy creatures are SVG files in `src/ui/theme/fantasy/`, drawn as CSS pseudo-elements. A screen opts an element in with `data-perch="dragon" | "moth" | "sprite"`; the owl (`.tabbar`) and the sleeping dragon (`.bookcase`) need no markup. They take no taps; the wisps, moth and sprite stand still with reduced motion.
- Components use a few semantic utilities: `surface`, `title`, `stat-value`, `fill-bar`, `btn-primary`, `banner` and `tint-cycle`. A new screen gets every theme for free by using them.
- Fonts are self-hosted with Fontsource. Only the Latin and Latin Extended subsets are precached for offline use.
- **Charts:** every theme uses the validated categorical palette in its fixed order, rotated so that slot 1 is the theme's hue:
  - Classic: blue
  - Aurora: violet
  - Bookshop: orange
  - Bullet journal: red
  - Fantasy: emerald (teal)
  - Midnight: green, using the dark steps
- Each rotation was re-run through the palette validator for its light and dark surfaces and passes. The contrast warnings for the light steps are the same as for the reference order and are covered by the table views.
- The heatmap and author map ramp is one hue: slot 1 mixed into the empty-cell colour at 30, 55, 80 and 100 %.

**Animation** (Motion and CSS keyframes; everything respects `prefers-reduced-motion`):
- Screens ease in when you change screen.
- Cards rise in a short stagger.
- The active tab highlight slides between tabs with a spring.
- Buttons press in. Bookshop and Bullet journal buttons move into their shadow.
- Progress and goal bars grow from zero. The goal pace marker pops in.
- Stat numbers count up, and glide to new values when the data changes.
- The streak flame flickers.
- Covers fade in once loaded.
- Changing theme cross-fades with the View Transitions API where it is supported.
- Finishing a book bursts confetti.
- Charts animate when their card scrolls into view rather than off screen:
  - bars grow from the baseline, and stacked series follow one after another
  - donuts sweep clockwise from the top
  - heatmap cells pop in week by week
  - author countries pop in by intensity
  - tooltips glide

### Seasonal: December

An Easter egg for the whole of December, by the device's local date (`src/domain/season.ts`, `src/ui/season/`):
- Zico wears a Santa hat wherever he appears: the logo, the Home buddy and the barking beagle. The hat is one SVG group (`src/ui/brand/SantaHat.tsx`) placed by a transform per artwork; its tip and pom-pom bob, faster when he trots, barks or is tapped. It is never part of the generated app icons.
- Every 3 to 6 minutes a gentle snow shower drifts over the app, the first one 2.5 s after opening. A shower lasts about 14 s, eases in and tapers off, and is drawn on one canvas that takes no taps. Flakes are dots and a few six-armed crystals with parallax and wind. Colours come from the theme tokens `--snow` and `--snow-glow`: white with a glow in the theme's colour on dark pages, a pale tint with a white halo on light pages.
- With reduced motion the hat stays (still) and there is no snow.
- The app re-checks the date around midnight, so the hat goes on by itself on 1 December.
- Demo mode only: Profile › About › Demo mode has a "December mode" switch (setting `demoDecember`, stored in the demo database so the real library never sees it) and a "Make it snow" button.
- The landing page (`/welcome/`) dresses up too, all of December by the visitor's local date (`src/landing/festive.ts`): Zico and the logos wear the Santa hat (`FestiveScope` in `src/ui/season/season.tsx`, since the landing page has no settings), a string of twinkling lights hangs under the top bar, a steady light snowfall (`<Snowfall steady />`, 40 % of a shower's peak, endless) falls behind the top bar, the background glows get red, green and gold tints, the hero shows a greeting pill and the footer a holiday line. `?december=1` previews it in any month and `?december=0` hides it. It is decided in the browser only, so the prerendered SEO HTML is always the everyday page. With reduced motion the lights stand still and no snow falls.

### Seasonal: bedtime pyjamas

By the device's local clock (`bedtimePhase` in `src/domain/season.ts`): from 18:00 to midnight (`evening`) Zico wears his pyjamas wherever he appears, from midnight to 06:00 (`night`) he is fast asleep in them, and from 06:00 (`day`) he is awake and dressed as usual:
- The logo and Home buddy get a striped nightcap (placed with the Santa hat's transform) and striped pyjama sleeves with cuffs under his paws; the barking beagle gets a striped pyjama body, collar, buttons and trouser cuffs. Art and colours live in `src/ui/brand/Pyjamas.tsx`; never part of the app icons.
- Asleep, the logo shuts his eyes, nods his head onto the book with slow breaths and lets z's drift up (`data-asleep`, `.hound-asleep`). The Home buddy uses its snoozing face and only says sleepy lines; no quotes, and milestone cheers wait for the morning. A tap half wakes him (sleepy face, a mumbled line) before he nods off again. The barking beagle still trots in, awake, when a book is added: the new book woke him.
- The switch is live: the app checks again just after the next 06:00, 18:00 or midnight (at most an hour away) and whenever it comes back to the screen.
- In December the Santa hat replaces the nightcap and the pyjamas turn Christmas red with cream stripes and green trim.
- The nightcap's pom-pom sways gently, faster when he trots or is tapped; still with reduced motion.
- Demo mode only: Profile › About › Demo mode has "Pyjama time" and "Fast asleep" switches (setting `demoPyjamas` in the demo database: `'evening'` or `'night'`; an older `true` means evening).

### Wardrobe

The reader dresses Zico in one hat, one pair of glasses and one outfit, each with None as an option (`src/domain/wardrobe.ts`, art in `src/ui/brand/WardrobeArt.tsx`, screen `/wardrobe`):
- Items: hats Wizard hat (`wizard`) and Beret (`beret`); glasses Reading glasses (`reading`) and Sunglasses (`shades`); outfits Cosy jumper (`jumper`, knit sleeves and a roll neck) and Bow tie (`bowtie`). Fixed colours like the rest of his art; never part of the app icons. Hats are drawn around the Santa hat's origin, so every hat goes on with the same per-artwork transform.
- He wears them everywhere he appears: the logo, the Home buddy and the barking beagle (side-on versions of the glasses, jumper and bow tie). The Home buddy takes his glasses off while snoozing.
- The choice is the setting `zicoWardrobe` (`{ hat, glasses, outfit }`, each an item id or null), so it goes into backups with the other settings. Unknown ids are dropped when read.
- Seasons win over the reader's pick (`resolveLook`): in December the Santa hat replaces any hat, all day; from 18:00 the pyjamas replace the outfit and the nightcap the hat (unless the Santa hat is on, then the pyjamas are the Christmas ones); asleep (midnight to 06:00) the glasses come off too. Reading glasses stay on in the evening. During December days his own outfit stays on, as there is no Christmas day outfit. The wardrobe screen says when a seasonal outfit is covering the picks.
- Where it lives: a shirt button on the Home buddy card, and a "Zico's wardrobe" section in Profile › Look. The screen shows a big preview (front and side on) and one row per slot of tiles (None plus each item, a radio group); a pick saves straight away, and "Take it all off" resets.
- Unlocks (later): every item has a `lock`, today always `{ kind: 'free' }`. An item can later name the achievement that unlocks it (`{ kind: 'achievement', achievement }`), and `isAvailable(item, unlocked)` decides whether the picker offers it. Nothing is tied to achievements yet.
### Dream journal

While Zico sleeps (midnight to 06:00), on about one night in four, he dreams a playful mash-up of the books the reader has been reading, such as "In my dream, Robin Hobb and J. R. R. Tolkien shared a cheese sandwich on a park bench. They saved me the crust." Dreams are made entirely on the device from templates; there is no language model and no server (`src/domain/dreams.ts`, words in `t.dreams.words` in `src/i18n/en.ts`).

- **A night** is named by the morning it ends on: the night of date D runs from the evening of D − 1 to 06:00 on D, and bedtime is D − 1. The latest finished dream is this morning's from 06:00, and yesterday's while Zico is still asleep.
- **Cast:** the books on Zico's mind at bedtime are books with a read open at bedtime and books started, read (session local date) or finished in the 14 days before, most recent first. Only what had happened by bedtime counts. With none, any book already in the library by bedtime can turn up. With an empty library he dreams one of a few generic dreams ("I dreamt the moon was a giant tennis ball…").
- **Plots** (`DREAM_PLOTS`), each with two wordings, and what they need from the cast: two authors share a snack or a tea party (two different authors); covers swap, or one book is found inside the reader's copy of the other (two books); two titles squashed into one, "Assassin's Hobbit" (two books, `mashTitles`: first half of one title and second half of the other, subtitles dropped); Zico falls asleep between two books and dreams of a figure picked by one book's genre (two books); he falls asleep on a book and dreams a figure picked by its genre chases him round a place picked by its genre (one book); the author takes him for a walk and reads the book to him, or asks for help with their next book (an author); a page of the current book flies off, or he is the bookmark on that page and doesn't peek ahead (a book being read with a page logged); the moon or the book reads him a quote the reader saved (a quote saved on a cast book before the night, one line of at most 110 characters); the books of a series line up like sausages, or he sleeps on a wobbly tower of them (a book in a series). Each of the 31 genres has its own figures and places (a dragon who only ate crumpets, a robot who wanted to be a dog); books without a genre use general ones. About 40 % of dreams end with a closing line ("Then I woke up with my tail wagging.").
- **No spoilers, nothing invented about a book:** every wording tells the dream as a dream ("I dreamt", "In my dream", "I fell asleep on") and keeps the books in the real world, as things Zico slept on, found by his pillow or had read to him. Figures and places are picked by genre but never said to come from a book or happen in it (no "straight out of", "from <title>", "in <title>"), and nothing is said about what happens in a book. A unit test checks every wording for this.
- **Which nights:** Zico dreams on about one night in four (`DREAM_CHANCE` 0.25). `dreamsOn(night)` decides it from the date alone (mulberry32 on `hashOf('dream night:<date>')`), so a night that had a dream always keeps it and the journal never changes its mind. The other nights he just sleeps: no card on Home that morning.
- **Randomness** is seeded from the night's date (mulberry32 on `hashOf('dream:<date>')`), so a night always tells the same dream and nothing is stored. Plots take turns in a fixed shuffled order, filtered to the ones the cast allows, so two nights in a row never tell the same kind of dream. A past dream only changes if the reading history before that night is edited, or the wordings change in a new version.
- **Home:** from 06:00 to noon (local time) a "Last night's dream" card sits under Zico, with his sleepy face, the dream in a speech bubble, links to the books in it and a link to the journal. Closing it stores the morning in the setting `dreamClosed`, so it stays away until the next morning. A sparkle twinkles beside him (still with reduced motion).
- **Journal** (`/dreams`, a moon button on the Home buddy card): the nights he dreamt, newest first ("Last night", then "The night before Thu, Nov 19"), back to the first night after the first book was added, at most 30 dreams from at most 120 nights back. While he sleeps the screen says he is asleep and may be dreaming. Each dream links to its books. With no dream yet it says "No dreams yet. Zico dreams on about one night in four, so check back in a morning or two."
- Demo mode only: Profile › About › Demo mode has a "Morning dream" switch (setting `demoDream` in the demo database) that shows the dream card on any day at any time, also after a night without a dream (last night then counts as a dream night in the journal too); turning it on also brings back a card closed earlier.

## Landing page

A second Vite entry (`welcome/index.html` → `src/landing/`, copy in `src/landing/copy.ts`, styles in `src/landing/landing.css`) served at `/welcome/`. The app itself stays at the site root so installed PWAs, the service worker fallback and deep links keep working; the service worker never serves the app shell for `/welcome/`.

- The landing page leads with features: Zico’s introduction, a pitch, six feature tiles that jump to their chapters (barcode scan, photo quotes, weekly goals and streaks, stats, Goodreads import, bookshelf), the Open the app button and a quiet "Free · No account · Works offline · Stays on your device" row, then a three-step "How it works". Chapters: find, quotes from photos (New), weekly goal + streak ladder (New), stats, sort, shelf + series, cheer, simple, and a single looks chapter "Make it yours, and dress me up!" (themes, the interactive wardrobe where Zico models looks every 2.6 s until the visitor taps, plus evening pyjamas and the December Santa hat). Copy lives in `src/landing/copy.ts`.
- Try the demo: the landing page sends visitors straight into demo mode. "Try the demo" is an outlined button next to Open the app in the hero and the finale (and in the top bar from 30rem up), each with the note "Play with two years of sample books. No sign-up, and nothing you do there touches your own library." Chapters with something to see end in a "See it in the demo" pill that opens that part of the app: find and sort → `/library`, goal → Home, stats → `/stats`, shelf → `/library?view=shelf`, cheer → `/achievements`, looks → `/wardrobe` (quotes and simple have none). The top bar also has a GitHub mark (inline SVG, label and tooltip "View source on GitHub") linking to the public repository. The links are `/demo?start=1&to=<path>`: `DemoScreen` starts demo mode by itself (showing "Making sample data…") and replaces the URL with `to`, which `demoTarget()` in `src/lib/demoLink.ts` limits to app paths (anything else lands on Home). The path is `/demo`, so the page load is never counted as a visit.
- A note from the maker: a thought bubble above Zico in the hero (cream cloud in Caveat handwriting, "A note from my human", pops in after the intro and bobs gently; still with reduced motion) opens a personal note from the maker, the same words as the README intro. The note is a cream ruled sheet with a strip of tape, tilted slightly, over a dimmed page. It is a native modal `<dialog>` rendered through a portal on `document.body` (page inert, focus starts on the close button and stays in the note), and closes on Escape, the close button or a tap anywhere around the paper; focus then returns to the bubble. Only the bubble is in the prerendered HTML. Code in `src/landing/StoryNote.tsx`, words in `landing.story` in `src/landing/copy.ts`.
- Search engines (on-page SEO, `scripts/landingSeo.ts`): at build time the landing page is rendered to static HTML inside `<div id="landing">` with a throwaway Vite SSR server, so crawlers and link previews read every chapter without JavaScript; `src/landing/main.tsx` still mounts with `createRoot`, which replaces that markup (no hydration, so time-of-day and December outfits never mismatch). `welcome/index.html` carries the title "Readhound: free book tracker and reading log with stats", a meta description, a canonical link to `<site>/welcome/`, Open Graph and Twitter card tags with `public/og-image.png` (1200 × 630, drawn by `npm run generate-og-image`, not precached) and JSON-LD (`WebApplication`, free offer, feature list). `__SITE_URL__` in that file becomes the public address: `SITE_URL` if set, else `https://readhound.app<base>`. The build also writes `sitemap.xml` at the base path (only the landing page) and, when the base is `/`, a `robots.txt` that allows everything except `/ocr/` and names the sitemap (crawlers only read robots.txt at a host root). The app shell (`index.html`, and the `404.html` copy that serves deep links) carries `<meta name="robots" content="noindex, follow">` and a `<noscript>` link to `/welcome/`, because it is empty until the app starts and each library is private; search results lead to the landing page instead. Crawler-only: installed PWAs, deep links and the service worker are unaffected. The landing page ends with a short FAQ (`landing.faq` in `src/landing/copy.ts`, native `<details>`), and the build adds FAQPage JSON-LD built from the same copy so the two cannot drift. The web app manifest declares `lang`, `dir` and `categories` (books, lifestyle, productivity). The app's routing, service worker and deep links are unchanged; the landing h1 stays "Hi, I’m Zico!" and the title tag carries the search words.

## Tech stack

| Concern | Choice |
| --- | --- |
| Language | TypeScript (strict mode) |
| UI framework | React 19 |
| Build tool | Vite |
| App shell | Progressive Web App (installable, offline via a service worker, e.g. vite-plugin-pwa) |
| Mobile apps (later) | Capacitor wrapping the same build for iOS and Android; camera plugin for ISBN barcode scanning |
| Routing | React Router |
| Styling | Tailwind CSS |
| Components | shadcn/ui (Radix primitives) |
| Animation | Motion (formerly Framer Motion) |
| Charts | Recharts for standard bar, donut and line charts; the heatmap and author map are plain SVG, the map projected with d3-geo (`world-atlas` + `topojson-client`) |
| Local database | Dexie on IndexedDB, with `useLiveQuery` for reactive screens |
| Server state and caching of Open Library calls | TanStack Query |
| Text recognition (quotes from page photos) | Tesseract.js, on the device, with self-hosted English and Danish models |
| Testing | Vitest and React Testing Library for units; Playwright for end-to-end |
| Hosting | Static files only, no backend. Live at https://readhound.app (GitHub Pages with a custom domain, apex primary, www redirects; HTTPS required for .app). Built with base `/`, landing at `/welcome/` |

The TypeScript types in this document are meant to be used directly (they live in `src/domain/types.ts`). Code is organised by layer: `sources/` (adapters and registry), `db/` (Dexie schema and repositories), `domain/` (status transitions, session logic, stat calculations as pure functions), `ui/` (screens and components). `CLAUDE.md` at the repository root has a file-by-file map and the working rules for the codebase.

## Storage

- **Local only:** all user data lives on the device. There is no backend and no account in version 1. The only network calls go to Open Library and, for series and genre detection, Wikidata's query service (plus the anonymous visit count, see Non-functional requirements).
- In the browser, data is stored in IndexedDB. The app requests persistent storage (`navigator.storage.persist()`) on every start so the browser doesn't evict it. Profile > Data > Backup shows the answer (`navigator.storage.persisted()`): a quiet line when the browser has promised to keep the data, otherwise a warning with an 'Ask the browser to keep my data' button (if the browser still says no, it suggests adding Readhound to the home screen). Browsers that can't say get a plain 'keep regular backups' line.
- Browser data can still be lost without warning (cleared site data, low storage, a new phone), so **export and import are essential**. The app reminds the user on Home to export a backup when the last one is more than 7 days old (before the first export, counted from the first book added); 'Later' hides the reminder for 3 days.
- **Backup file:** in browsers with the File System Access API (Chrome on desktop and Android, version 158 or later: Chrome 153 closes the tab when it reads a stored file handle back, `MIN_CHROME_FOR_BACKUP_FILE` in `src/lib/fileAccess.ts`), Profile > Data > Backup offers 'Choose a backup file'. The reader picks a file once with the save picker, ideally in a folder that syncs elsewhere (Google Drive and the like), and the app writes a complete backup there in the Export backup format, so it imports with Import backup. After that `AutoBackupFile` (`src/ui/backupFile/`, mounted in the app shell) writes the file when the app opens, 2 seconds after the last change to any backed-up table (Dexie's `storagemutated` event, `changesBackup` in `src/db/backupFile.ts`) and when the app goes to the background. A save counts as a backup for the reminder. The file handle lives in the Dexie table `fileHandles` (key `backupFile`, with the file name, `savedAt` and `failedAt`), which is never part of a backup. Browsers may want writing allowed again on a later visit, which needs a tap: on opening the app that waits quietly, and after the first change a small banner ('Your backup file has new changes to save.' + Save) asks. The section shows the file name and last save, with Save now, Choose another file and Stop (which forgets the handle and leaves the file). Not offered in demo mode; other browsers see a line suggesting regular exports. The danger zone clears the handle with everything else, so it never writes an empty library over the file.
- **Noticing a lost library:** while the real library has books, the app notes the count in `localStorage` (`readhound.bookCount.<database name>`, never in demo mode). If the app then opens to an empty library and the note is still there, every screen shows 'Your library looks empty' with the earlier count, an 'Import a backup' link to Profile > Data and 'Start fresh', which forgets the note. Emptying the library during a visit (removing the last book, the danger zone) clears the note instead, so it only fires when the data vanished between visits. It can't help when the browser clears `localStorage` too.
- All storage access goes through a repository layer, so sync or a server can be added later without touching screens or stats.
- **Dexie versions** (`src/db/schema.ts`): 1 the core tables, 2 `series` and `seriesMembers`, 3 `covers`, 4 `challenges`, 5 `fileHandles` (the backup file's handle, device-only, not in backups). A new table or index is a new `this.version(n)` call; earlier versions are never edited.
- **Backup format versions** (`BACKUP_VERSION` in `src/db/backup.ts`): 1 core tables, 2 adds series, 3 cover photos, 4 challenges. Every version up to the current one still imports. A new optional field on an existing record needs no bump; a new table does.
- **Settings:** the `settings` table holds key/value preferences that belong to the library and go into backups. Every key is a constant in `src/domain/settings.ts` and must never be renamed (old backups use it). Read and write them with `getSetting` / `putSetting` / `deleteSetting` (`src/db/settings.ts`) or the live `useSetting` hook (`src/ui/hooks/useSetting.ts`).
- **Per-device preferences** live in `localStorage`, not in the database or backups: `readhound.theme` (theme), `readhound.demo` (demo mode on), `readhound.barkSound` (the bark sound), `readhound.googleBooksKey` (the reader's Google Books API key) and `readhound.bookCount.<database name>` (books last seen, for noticing a lost library).
- **Demo database:** demo mode opens a second IndexedDB database, `readhound-demo`, seeded from `src/demo/sampleLibrary.ts` through the backup restore path. `seedDemo()` refuses any other database name, so sample data can never reach the real library.

## Non-functional requirements

- **Responsive:** usable from 360 px wide; touch targets at least 44 px.
- **Speed:** library and stats screens render in under 500 ms with 2,000 books and 50,000 sessions.
- **Offline:** the library, logging progress and stats work offline; search needs a connection and says so.
- **Text:** full Unicode, including Danish æ, ø, å; search on the local library ignores case and diacritics.
- **Language:** UI in English first; strings kept in a translation file so Danish can be added.
- **Data ownership:** export everything as JSON (complete) and CSV (library and reads); import the app's own JSON losslessly.
- **Accessibility:** WCAG 2.1 AA contrast, labelled controls, charts with a text or table alternative.
- **Visit counting:** the only data sent anywhere about use is an anonymous visit count with [GoatCounter](https://www.goatcounter.com/) (endpoint `https://readhound.goatcounter.com/count`, script `https://gc.zgo.at/count.js`), so we know how many people open the landing page and the app. `src/lib/visitCount.ts` loads the script at most once per page load with `no_onload` and counts a fixed page name: `landing` (from `src/landing/main.tsx`) or `app` (from `src/main.tsx`), never the route, book or search. No cookies, no personal data. Counting only happens when the build sets `VITE_GOATCOUNTER_ENDPOINT` (only the GitHub Pages deploy workflow does), and is skipped on localhost, in automated browsers (`navigator.webdriver`, so e2e/CI) and in demo mode (`/demo` path or the `readhound.demo` flag). It is a cross-origin request the service worker doesn't handle, so offline or blocked counting fails silently and the app keeps working. Wording: the landing page says "no cookies" (not "no tracking") and doesn't mention the count; Profile > About still describes it.
- **Feedback:** Profile > About has a 'Send feedback' button and the landing page footer a 'Send feedback on GitHub' link. Both open GitHub's New issue page on the repository in a new tab with a prefilled body: two prompts, then a collapsed details block with the app version, where it was opened from (`app` or `landing`), the theme (app only) and the browser user agent. No library data is ever included, and nothing is sent until the visitor submits the issue themselves (a free GitHub account is needed, which the About text says). No labels or templates are set, so no repository settings are needed. All GitHub knowledge lives in `src/lib/feedback.ts`, so a relay that files issues without a GitHub account can replace it later.
- **Testing:** unit tests for every stat definition and status transition; adapter tests against recorded Open Library responses, not the live API.

## Version 1 acceptance criteria

1. Searching "Project Hail Mary" or its ISBN 9780593135204 returns the book; adding it creates a library entry with title, author, page count and cover.
2. Searching "froken smilla" finds "Frøken Smillas fornemmelse for sne".
3. A search with no results offers manual entry prefilled with the query; a manual book with only title and author can be saved and tracked.
4. Editing a found book's page count persists after a refresh from Open Library.
5. Every transition in the status table behaves as specified, including DNF with a stop page and starting a reread.
6. Logging "page 120" then "page 180" creates two sessions of 120 and 60 pages.
7. Every stat in the definitions table is shown and matches a hand-calculated value on a fixed test data set.
8. The app works on a phone browser, and offline for everything except search.

## Open questions

- Sync between devices later (decided for now: data lives only on the device; see Storage)
- Accounts and sign-in, if data is synced
- Importing from a spreadsheet or other services than Goodreads
- Source for author country (for example Wikidata, which Open Library authors often link to), or manual entry per author
- Original language of translated books: Open Library doesn't always record it, so it may need user input

## Decision log

| Date | Decision |
| --- | --- |
| 2026-11-25 | Start as a mobile-first web app; cross-platform later |
| 2026-11-25 | Books come from an external catalog; manual entry only as a last resort |
| 2026-11-25 | Open Library is the only source for version 1, behind a pluggable source interface |
| 2026-11-25 | Track the specific edition the user owns, linked to its work |
| 2026-11-25 | Users can edit details of found books; the app keeps its own categories |
| 2026-11-25 | Search and add books to a personal library; custom lists |
| 2026-11-25 | Statuses: to read, currently reading, finished, DNF (with its own DNF pile) |
| 2026-11-25 | Data lives only on the device for now; no hosting or backend |
| 2026-11-25 | Tech stack: React + TypeScript PWA, wrapped with Capacitor for mobile later |
| 2026-11-25 | Notes are plain text (markdown allowed, shown as written); the rating scale is 0.5–5 in half steps |
| 2026-11-25 | Backup reminder: counts from the last JSON export, or from the first book added before any export; "Later" hides it for 7 days |
| 2026-11-25 | JSON import replaces everything on the device after a confirmation; CSV exports are for spreadsheets only |
| 2026-11-25 | Demo mode: a separate `readhound-demo` database with about two years of generated sample reading; the real library is never touched |
| 2026-11-25 | Charts: Recharts for standard charts; the heatmap and author map are plain SVG with d3-geo, so Visx isn't needed. Chart colours use the validated reference categorical palette, with every chart also readable as a table |
| 2026-11-25 | Heatmap intensity: steps 1–4 are quarters of the biggest reading day in the last 12 months |
| 2026-11-25 | Achievement (formerly milestone) unlock dates are worked out from the data instead of stored, so imports and edits keep them right |
| 2026-11-25 | Wait before starting counts first reads that began after the day the book was added; books added as reading or finished are left out |
| 2026-11-25 | Year in review: a full-screen card sequence per year (from Stats, and on Home in December), saved as a 1080 × 1350 PNG drawn on a canvas, shared through the phone's share sheet where available |
| 2026-11-25 | Four themes (Classic, Aurora, Bookshop, Midnight), chosen per device in Profile; motion across screens and charts, all honouring reduced motion |
| 2026-11-25 | Danger zone at the bottom of Profile: deletes the whole personal database (settings and cache included) after an export offer and typing DELETE; keeps the theme; hidden in demo mode and never touches the demo database |
| 2026-11-25 | Achievement system replaces milestones: 14 tiered families (bronze to platinum), 13 specials, points and six dog-themed reader levels; derived from the data, only the seen state is stored so each unlock toasts once |
| 2026-11-25 | Series tracking: series linked per work with decimal positions and not-owned gaps; detection from Wikidata (P179/P1545 by Open Library ID) with Open Library's series label as fallback, offered as one-tap suggestions plus a library scan; Library > Series, a series filter, Next in series on Home; Completionist, Trilogy and Back to back achievements; backup format version 2 |
| 2026-11-25 | Recommendations from an on-device taste profile, built from ratings, favourites, finishes and DNFs. Open Library searches by the top authors and subjects, ranked by a weighted fit with a reason per pick; dismissals are stored in settings. Smarter in-browser similarity can come later as an extra ranking term |
| 2026-11-25 | Series detection also matches Wikidata by title and author, and falls back to the most common series label across a work's Open Library editions (found with Assassin's Apprentice: the added edition had no series label, and Wikidata may not carry the book's Open Library ID) |
| 2026-11-25 | Genres are prefilled automatically from a fixed list of 31 genres. Evidence comes from the book's subjects, its other editions, Wikidata P136, series and author fallbacks, and learned corrections. Suggestions are chips to confirm when adding a book, and a backfill screen covers the existing library. Subject tags are left out for now |
| 2026-11-25 | "Owned" is a flag on each book, not a fifth status, because owning is independent of reading (an owned book can be to read, reading, finished or DNF). Format is the edition's existing format. Library gets an Owned chip that combines with the status chips, and stats get an "Owned but not read" card. No backup format change: the field is optional and absent means not owned |
| 2026-11-25 | Cover photos: when a book has no cover or a bad one, the reader takes a photo or picks an image, crops it to 2:3 and it is saved on the device as a JPEG (at most 600 × 900) in a separate `covers` table, shown through the `coverUrl` override so removing it brings the source cover back. Included in backups (format version 3; older backups still import) |
| 2026-11-26 | Goodreads import from the standard CSV export: adds to the library (duplicates by ISBN or title and author are skipped), matches Open Library by ISBN then title and author with manual books as fallback, maps shelves to statuses, owned, favourite, genres and lists, and makes dated reads from Date Read and Read Count. Reads without a known start are flagged `startUnknown` so time-to-finish stats skip them. Series detection then runs for the imported books, with the Goodreads series label as fallback |
| 2026-11-26 | December Easter egg: for all of December (local date) Zico wears a Santa hat everywhere and snow falls now and then (respecting reduced motion, tinted per theme). A demo-only switch on the Profile screen forces it on for testing |
| 2026-11-29 | Quotes from page photos: photograph a page, frame the passage with a free-form box (zoom, pan, turn), read it on the device with Tesseract.js (English and Danish models served by the app, cached for offline use after first use), tidy line breaks and hyphenation, then check and edit before saving as a quote note. No server OCR, no stored photo, no backup format change |
| 2026-11-29 | Anonymous visit counts with GoatCounter: one count per page load under fixed names `landing` and `app`, no cookies or personal data, only in the deployed build, never on localhost, in automated browsers or demo mode; best effort, so blocking or offline changes nothing. Landing copy says "no cookies" instead of "no tracking" |
| 2026-11-29 | Moved to the custom domain readhound.app: base path `/`, canonical/sitemap/OG on readhound.app, robots.txt at the root |
| 2026-11-29 | Landing page SEO: prerendered static HTML, title/description/canonical, Open Graph + Twitter preview image, JSON-LD and a sitemap. The landing page no longer mentions the visit count |
| 2026-11-30 | Pages read before a book was added don't count toward any day: `Read.startPage` holds the page already reached, set on the add step or by answering the first page log's "Did you read all N pages just now?". A first session logged on the day of adding can be turned into the start page afterwards |
| 2026-11-30 | Try the demo from the landing page: hero, finale and per-chapter links go to `/demo?start=1&to=…`, which starts demo mode without the extra button press and opens the matching screen |
| 2026-11-30 | A thought bubble above Zico in the landing hero opens a handwritten-style note from the maker, closed by Escape, a close button or a tap around it |
| 2026-12-04 | Reading challenges: goals with a time window made of books tasks (finished books matching rules such as genre, language, pages, author country, list or reread, or counting different authors/genres/languages/countries) and checklist items; ten ready-made ones plus fully custom ones; a badge when complete, celebrated once. Stored in a `challenges` table, backup format version 4 |
| 2026-12-04 | Zico reads out the reader's own saved quotes alongside the classic-book quotes, on by default with its own switch. Saved quotes get a share of quote turns that grows with their number (up to half), and share the no-repeat history with the classic quotes |
| 2026-12-04 | Year in review became Zico's Wrapped: a themed story of slides hosted by Zico, with reader type, busiest month, a saved quote and a share card with Zico on it; a Wrapped card on Home all December |
| 2026-12-06 | Each book's quotes get their own quote library screen with search and ordering; settings keys live in one module (`src/domain/settings.ts`) read through shared helpers, and display formatting in `src/ui/format.ts`; agent and contributor rules live in `CLAUDE.md` |
| 2026-12-07 | Pages read today, this week (Monday to Sunday), this month and this year: a Home card with the four numbers and a Pages read screen with the period before, pages per day or month, and the books behind the pages |
