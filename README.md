# Readhound

## A note from me

Hi, I'm Kasper. I built Readhound for myself (well, a stretch maybe! I made a clanker do it for me) because I wanted a reading app that fit my needs whilst having a cozy and playful atmosphere because that is obviously mandatory.

Zico the beagle, the app's mascot and your most loyal reading companion, is based on our old family beagle, who is no longer with us. Giving him a little presence in my book universe felt like a nice way to keep him around.

I've shared Readhound simply in case someone else finds it useful too. If you have thoughts, ideas or find a bug, feedback is always welcome as a [GitHub issue](https://github.com/CodingBeagle/readhound/issues).

## About Readhound

A book reading tracker that keeps everything on your device. Track what you're reading, sort your library your own way, and dig into statistics about your reading, with Zico the beagle cheering you on.

**Try it:** https://readhound.app (about the app: https://readhound.app/welcome/, sample data: https://readhound.app/demo)

Readhound is a mobile-first Progressive Web App. There is no account and no server: your library lives in the browser's IndexedDB, works offline, and can be exported and restored as a backup at any time.

## Features

- **Find books fast:** search [Open Library](https://openlibrary.org) by title, author or ISBN (with [Google Books](https://books.google.com) as a fallback once you add your own free API key), scan a book's barcode with the camera, or enter a book by hand. Every detail of a found book can be edited, and books are tracked as the edition you own.
- **Reading progress:** statuses to read, reading, finished and DNF, quick "I'm on page N" logging as dated reading sessions, and rereads as separate reads.
- **Your library, your way:** custom lists, genres suggested automatically, an owned flag, cover photos, and list, grid or bookshelf views.
- **Series:** series detected from Wikidata and Open Library, with what you've read, what's missing and what comes next.
- **Stats:** pages read today, this week, this month and this year, reading habits, pace, streaks, a reading heatmap, an author map, Zico's Wrapped (your reading year as a story, with a card to share), a book world map where every finished book becomes a castle, tower, city, harbour, village, temple or forest (Zico travels into the fog of war as you read, with encounters on the way, and the next place appears when you finish the book), and achievements.
- **Goals and challenges:** a weekly pages goal with week-after-week streaks, and reading challenges (ready-made or your own rules, such as genre, language, page count or author country) that earn badges.
- **Quotes from a photo:** photograph a page, frame the passage, and on-device text recognition (English and Danish) turns it into a saved quote.
- **Recommendations:** "For you" picks from an on-device taste profile.
- **Goodreads import** from the standard CSV export.
- **Make it yours:** six themes, Zico's wardrobe, and a few seasonal surprises.
- **Zico's dream journal:** on some nights Zico dreams up funny mash-ups of the books you're reading, tells you last night's dream in the morning, and keeps his dreams in a journal. Made on your device from your library, no AI service involved.
- **Your data stays yours:** JSON and CSV export, JSON import, a backup file kept up to date by itself (in browsers that allow it), weekly backup reminders, a check that the browser has promised to keep your data, and a clear warning if your library ever goes missing. The only usage data collected is an anonymous visit count (see [Privacy](#privacy)).

## Getting started

Requires Node 22 (see `.nvmrc`).

```sh
npm install
npm run dev        # dev server at http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build the production PWA and landing page into `dist/` |
| `npm run preview` | Serve the production build locally (service worker included) |
| `npm run typecheck` | Run TypeScript in build mode |
| `npm run lint` | Lint with oxlint |
| `npm test` | Run the unit and screen tests once with Vitest |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run e2e` | Run the end-to-end tests with Playwright against the production build (run `npm run build` first) |
| `npm run generate-icons` | Regenerate the logo and app icons in `public/` |
| `npm run generate-og-image` | Regenerate the link preview image `public/og-image.png` |
| `npm run verify-quotes` | Check every built-in book quote word for word against its Project Gutenberg text |

To serve from a sub-path, build with `BASE_PATH=/some-path/ npm run build`.

To try the stats without entering your own books, open **Profile › About › Demo mode** (or `/demo`). It switches to a separate `readhound-demo` database filled with about two years of generated reading from `src/demo/sampleLibrary.ts`. Leaving demo mode returns to your own library untouched.

## Tech stack

React 19, TypeScript (strict), Vite, Tailwind CSS 4 with shadcn/ui, React Router and vite-plugin-pwa. Dexie stores everything in IndexedDB, and screens read it through `dexie-react-hooks` live queries; TanStack Query handles Open Library calls. Recharts and d3-geo draw the charts, Motion and canvas-confetti handle animation, `barcode-detector` (with a ZXing WebAssembly fallback) reads barcodes, and Tesseract.js does on-device text recognition. Tests use Vitest, React Testing Library, fake-indexeddb and Playwright.

## Code layout

```
src/
  app/        router, app root and the services provider (database, repositories, book sources)
  db/         Dexie schema, repositories, read models, imports and backup export/import: every write to stored data goes through here
  demo/       sample data generator for demo mode
  domain/     record types and pure logic: status transitions, sessions, stats, achievements, genres, series
  i18n/       UI strings (English; kept in one file so more languages can be added)
  landing/    the landing page at /welcome/
  lib/        small shared helpers
  sources/    book source adapters and registry (Open Library, Google Books, Wikidata lookups)
  ui/         screens, layout, components and hooks (shadcn/ui lives in ui/components/ui)
welcome/      HTML entry of the landing page (second Vite entry)
public/       static files: logo, app icons, link preview image
scripts/      build helpers: icons, preview image, landing page prerendering, OCR models, quote checks
e2e/          Playwright end-to-end tests
docs/         design document
```

The full specification, covering the data model, the Open Library adapter, status transitions, reading sessions, stat formulas and screens, is in [`docs/design.md`](docs/design.md). Keep it up to date when behaviour changes. [`CLAUDE.md`](CLAUDE.md) has a file-by-file map of the code, the key concepts and the rules for working on it (also read by coding agents; [`AGENTS.md`](AGENTS.md) points to it).

## Book sources

`src/sources/` is a pluggable book-source layer: a `BookSource` interface, a `SourceRegistry` that asks sources in priority order (the UI only talks to the registry), ISBN helpers, a throttled and cached HTTP client, the Open Library adapter and the Google Books adapter (asked when Open Library finds nothing, only with the reader's own API key). More catalogs can be added as extra sources without touching the rest of the app.

Open Library asks apps to identify themselves with `User-Agent: Readhound/<version> (<contact email>)`. Browsers can't send that header to Open Library (its CORS rules reject it), so the web app doesn't, and it throttles itself to Open Library's limit for unidentified clients of 1 request per second. Outside the browser the header is sent, with the contact email from `VITE_OPENLIBRARY_CONTACT_EMAIL` if set.

## Testing

- **Unit and screen tests** (Vitest): every stat and status transition, the adapters against recorded Open Library responses in `src/sources/openlibrary/__fixtures__` (never the live API), and the real routes rendered against a throwaway IndexedDB.
- **End-to-end tests** (`e2e/`, Playwright): the production build in a phone-sized Chromium, covering adding books (including barcode scanning with a fake camera), logging reading, backups, demo mode, stats and more. Open Library is stubbed with the recorded fixtures, and the service worker is blocked so every test starts fresh.

CI runs lint, type checks, unit tests, the build and the end-to-end tests on pushes to `main` and on every pull request.

## Deployment

Every push to `main` builds the app and publishes it to GitHub Pages at https://readhound.app (`.github/workflows/deploy.yml`). The build uses the `/` base path and `SITE_URL=https://readhound.app/`, and copies `index.html` to `404.html` so deep links such as `/stats` load the app. The landing page is prerendered to static HTML at `/welcome/` for search engines and link previews.

## Privacy

Readhound has no backend and no accounts. Network calls go to Open Library and Wikidata for book data, and to Google Books only if the reader saves their own API key (kept on the device, not in backups). The deployed site also sends an anonymous page-load count to [GoatCounter](https://www.goatcounter.com/) under the fixed names `landing` and `app`, with no cookies, routes or book data. Counting only happens when the build sets `VITE_GOATCOUNTER_ENDPOINT`, and it is skipped on localhost, in automated browsers and in demo mode (`src/lib/visitCount.ts`).
