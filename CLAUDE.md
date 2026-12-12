# Readhound: guide for agents and contributors

Readhound is a mobile-first PWA for tracking reading: a personal library of book editions, reading sessions, notes and quotes, lists and genres, series, goals and challenges, and many statistics, with Zico the beagle as mascot. Everything is stored on the device in IndexedDB. There is no backend and no account. It is deployed as static files to https://readhound.app (GitHub Pages) on every merge to `main`.

- **What the app should do** (data model, rules, formulas, screens, decisions): [`docs/design.md`](docs/design.md). It is the specification. Read the section for the feature you touch before changing it, and update it in the same PR when behaviour changes.
- **Public overview and scripts**: [`README.md`](README.md).
- **This file**: where things live and how to work on the code responsibly.

## Commands

Node 22 (`.nvmrc`). Install with `npm ci`.

| Command | Use |
| --- | --- |
| `npm run dev` | Vite dev server on http://localhost:5173 |
| `npm run lint` | oxlint (`.oxlintrc.json`). A handful of `only-export-components` / `set-state-in-effect` warnings already exist; add no new ones |
| `npm run typecheck` | `tsc -b` (strict) |
| `npm test` | Vitest unit + screen tests (jsdom, fake-indexeddb) |
| `npm run build` | Type-check, then build the app and the landing page into `dist/` |
| `npm run e2e` | Playwright against the production build (run `npm run build` first; it serves `dist/` with `vite preview` on port 4173). In a cloud sandbox Chromium is preinstalled: never run `playwright install` there |
| `npx vitest run src/domain/stats` / `npx playwright test e2e/shelf.spec.ts` | Run one area while iterating |
| `npm run generate-icons`, `npm run generate-og-image` | Re-render icons / link preview image after changing Zico's art (`src/ui/brand/houndArt.ts`) |
| `npm run verify-quotes` | Check the built-in book quotes word for word against Project Gutenberg texts (needs network) |

CI (`.github/workflows/ci.yml`) runs exactly lint, typecheck, test, build, e2e on every PR. Deploy is `.github/workflows/deploy.yml`.

## Architecture

Layers, from the outside in. Each layer only imports from layers below it.

```
ui/ (React screens, components, hooks)
  │ useServices(), useLiveQuery(...)
app/services.tsx  ── Services: db, repositories, book sources, clock (swapped for demo mode)
  │
db/ (Dexie schema, repositories, read models, backup, imports)      sources/ (Open Library, Wikidata, HTTP client)
  │                                                                     │
domain/ (record types and pure logic: transitions, sessions, stats, achievements, genres, series, challenges ...)
```

- **domain/** is pure TypeScript: no Dexie, no React, no fetch. Stats, rules and formulas live here and are unit tested against fixed data.
- **db/** owns every write to IndexedDB (UI code only reads, through live queries). Repositories (`LibraryRepository`, `CollectionsRepository`, `SeriesRepository`, plus function modules) do multi-table writes in one transaction. Read models (`db/queries.ts`, `db/stats.ts`) join tables for screens.
- **sources/** is the pluggable book catalog layer: `BookSource` interface (`sources/types.ts`), `SourceRegistry` (asks sources in priority order; the UI only talks to the registry; a failing fallback source counts as no match), the Open Library adapter, the Google Books fallback adapter (only with the reader's own key, `lib/googleBooksKey.ts`), a throttled and cached `HttpClient`, Wikidata lookups for series and genres.
- **ui/** reads data through live queries (`dexie-react-hooks`), so screens update by themselves after any write. TanStack Query is used only for network calls (Open Library searches and lookups).
- **Services** (`src/app/services.tsx`) bundle the database, repositories, sources and an injectable `Clock`. Tests pass their own services; demo mode swaps in a second database.

Entry points: `index.html` → `src/main.tsx` → `src/app/App.tsx` → routes in `src/app/routes.tsx` (all inside `ui/layout/AppShell.tsx`). The landing page is a second Vite entry: `welcome/index.html` → `src/landing/main.tsx`.

## Where things live

```
src/
  main.tsx                 app bootstrap: theme, persistent storage, visit count
  app/                     App, routes, ServicesProvider (+ demo switch)
  db/
    schema.ts              Dexie database, every table and version
    library.ts             add books (source/manual), edit details, status changes, log sessions, cover photos
    collections.ts         lists, categories, notes/quotes
    series.ts, seriesScan.ts   series and members, "find series for my library"
    genres.ts              gather genre evidence, apply suggestions, learning
    challenges.ts          challenge CRUD and checklist ticks
    goodreadsImport.ts     Goodreads CSV import (duplicates, OL matching, writing)
    backup.ts              createBackup / restoreBackup (JSON), libraryCsv / readsCsv, clearEverything
    backupFile.ts          the auto-saved backup file: handle row, writeBackupFile, changesBackup
    settings.ts            getSetting / putSetting / deleteSetting
    queries.ts, stats.ts   read models for screens (loadLibrary, loadStatsModel)
    clock.ts               Clock interface, today(), newId()
    httpCache.ts           IndexedDB cache for the HTTP client
  domain/
    types.ts               stored record types (mirror the design doc Schema)
    settings.ts            every settings key (constants)
    effective.ts           overrides-win-over-source values
    bookView.ts            joined view of one library entry + library filter/sort
    transitions.ts         status transition planning
    sessions.ts            session validation, current page, start page
    stats/                 stats model (model.ts) and pure stat functions; wrapped.ts, yearInReview.ts
    achievements.ts        achievement families, specials, points and levels (incl. series ones)
    challenges.ts          challenge model, criteria, progress, windows, templates
    genres.ts, terms.ts    31-genre list, subject mapping, scoring
    recommendations.ts     taste profile and ranking for "For you"
    series.ts              series rules, next in series
    weeklyGoal.ts          weekly pages goal and streak weeks
    buddy.ts               Zico's moods, lines and milestones
    worldMap.ts            book world map layout (places by genre, road from home village, fog of war, Zico's journey by reading progress, seeded events), deterministic
    quotes.ts, quoteData.ts, quoteTypes.ts, quoteLibrary.ts   classic and saved quotes, quote search
    season.ts              December and bedtime phases (pure)
    wardrobe.ts            Zico's outfits and resolveLook
    dreams.ts              Zico's dreams: cast of recent books, template plots, journal nights
    covers.ts, pageCrop.ts, ocr.ts   crop maths, OCR text cleanup
    goodreads.ts, csv.ts   Goodreads parsing and mapping
    backup.ts, dates.ts, editions.ts, spines.ts
  sources/
    registry.ts, types.ts, http.ts, isbn.ts, index.ts (createDefaultRegistry etc.)
    openlibrary/           adapter, mappers, recorded fixtures (__fixtures__), fixtureFetch for tests
    googlebooks/           fallback adapter (reader's own API key), mappers, sample fixtures, googleBooksFixtureFetch
    series/                Wikidata + Open Library series detection
    genres/                Wikidata genre lookup (P136)
  ui/
    screens/               one file per route (HomeScreen, LibraryScreen, BookScreen, StatsScreen, ...); screens.test.tsx renders real routes
    profile/               Profile tabs: GoalsTab, BooksTab, LookTab, DataTab, AboutTab, DangerZone, ProfileTabs (profileLink)
    wrapped/               Zico's Wrapped: WrappedScreen, slides.tsx, shareImage.ts, Home WrappedCard
    worldMap/              book world map art (mapArt.tsx, WorldMapArt.tsx), Home WorldMapCard
    books/                 book list items, shelf, log forms, notes, series section
    brand/                 Zico art: HoundLogo, BeagleBuddy, BarkingBeagle, SantaHat, Pyjamas, WardrobeArt, houndArt.ts
    season/                FestiveScope / providers (useFestive, useBedtimePhase, useLook), Snowfall
    stats/                 charts, heatmap, author map
    theme/                 theme list (themes.ts), picker, Fantasy creature SVGs
    backupFile/            AutoBackupFile (keeps the backup file up to date), useBackupFile
    dreams/                Zico's dream journal: Home DreamCard, useDreams (screen: screens/DreamJournalScreen)
    achievements/, challenges/, recommendations/, genres/, series/, weekly/, quotes/, covers/, scan/, search/
    motion/                confetti, bark (celebrateNewBook), count-up, reveal
    layout/                AppShell, tab bar, banners, Section, EmptyState
    hooks/                 useLibrary, useStatsModel, useSetting, useCollections, ...
    components/ui/         shadcn/ui primitives
    format.ts              shared display formatting (formatNumber, dayLabel, monthLabel, languageName, countryName)
  i18n/en.ts               every UI string, accessed as `t` from `@/i18n`
  landing/                 landing page (LandingPage, copy.ts, StoryNote, festive.ts, landing.css)
  lib/                     visitCount (GoatCounter), feedback (GitHub issue link), demoLink, googleBooksKey, utils (cn)
  demo/                    sample library generator and seedDemo
  index.css                Tailwind, theme tokens for all six themes, semantic utilities, animations
scripts/                   Vite plugins (landingSeo prerender + sitemap/robots, ocrAssets) and generators
e2e/                       Playwright specs; fixtures.ts stubs Open Library and Wikidata
docs/design.md             the specification
```

Imports use the `@/` alias for `src/`.

## Key concepts

- **Edition-first.** A library entry (`LibraryEntry`) is the reader's copy of one specific `Edition`, which belongs to a `Work` with `Author`s. Works, editions and authors are unique by `sourceRef` (`{source, id}`); manual books have none.
- **Overrides.** User edits go into `edition.overrides` and always win (`effective()` / `effectiveEdition()` in `domain/effective.ts`). A refresh from the source never touches overrides. `borrowed` marks a page count or cover copied from the work or another edition. A cover photo is the override `coverUrl = "readhound-cover:<id>"` pointing into the `covers` table.
- **Status vs. reads vs. sessions.** `status` is one of `to_read | reading | finished | dnf`. A `Read` is one attempt (rereads are new reads); at most one open read per entry. Progress is logged as `ReadingSession`s (`fromPage → toPage`, `startedAt`, `timeZone`). Status changes go through `planTransition` (`domain/transitions.ts`). `Read.startPage` holds pages read before the book was added (counted on no date); `Read.startUnknown` marks imported reads with a stand-in start date. Both are skipped by time-to-finish stats.
- **Stats** are computed on demand from a joined `StatsModel` (`domain/stats/model.ts`) built by `loadStatsModel`. The counting rules in the design doc (finished reads count by `endedOn`, pages by session local date) apply everywhere. Achievements and challenge progress are also derived from data, never stored; only "already celebrated" ids are stored, in settings.
- **Notes and quotes** are both `Note` records; `kind: 'quote'` makes a quote. They feed the quote library, Zico's saved-quote turns and Wrapped.
- **Settings** (`settings` table, part of backups): keys only in `src/domain/settings.ts`; access only through `getSetting` / `putSetting` / `deleteSetting` (`db/settings.ts`) or `useSetting` / `usePreferredLanguages` (`ui/hooks/useSetting.ts`). Per-device preferences that must not be in backups use `localStorage` (`readhound.theme`, `readhound.demo`, `readhound.barkSound`, `readhound.googleBooksKey`, `readhound.bookCount.<db>`).
- **Dexie versions and backup format.** Dexie schema versions in `db/schema.ts`: 1 core, 2 series, 3 covers, 4 challenges, 5 fileHandles (backup file handle, never in backups). Backup `BACKUP_VERSION` in `db/backup.ts` is 4 (2 series, 3 covers, 4 challenges); all older versions must keep importing.
- **Demo mode.** `/demo` (Profile › About) switches `Services` to a separate IndexedDB database `readhound-demo`, seeded from `src/demo/sampleLibrary.ts` through the backup restore path. Demo-only switches (`demoDecember`, `demoPyjamas`) live only in that database. Stats and visual work should be checked against the demo data.
- **Themes.** Six themes (`classic`, `aurora`, `bookshop`, `journal`, `fantasy`, `midnight`) are a `data-theme` attribute on `<html>` that overrides CSS tokens in `src/index.css`. Components use semantic utilities (`surface`, `title`, `stat-value`, `fill-bar`, `btn-primary`, `banner`, `tint-cycle`, `no-scrollbar`) so every theme styles them automatically. Chart colours are `--chart-1..5`, a validated categorical palette rotated per theme.
- **Zico's look** is layered: the reader's wardrobe (`zicoWardrobe` setting) is overridden by the season and the hour (`resolveLook` in `domain/wardrobe.ts`): all of December (local date) a Santa hat, 18:00–24:00 pyjamas and nightcap, 00:00–06:00 asleep (no quotes, no cheers). Phases come from `domain/season.ts`; React providers and hooks (`useFestive`, `useBedtimePhase`, `useLook`) from `ui/season/season.tsx`. Each night he dreams a mash-up of recent books (`domain/dreams.ts`, words in `t.dreams.words`), derived from the date and library, never stored. User-facing text calls him Zico (`t.mascot`); code names stay generic (`BeagleBuddy`, `HoundLogo`).
- **Network.** Open Library (search, editions, ISBN, covers), Google Books (fallback, only with the reader's own API key), Wikidata SPARQL (series, genres), GoatCounter (anonymous visit count, deploy builds only), self-hosted Tesseract OCR assets under `/ocr/`. All Open Library traffic goes through the throttled, cached `HttpClient` (1 request/s in the browser).

## Rules for working on this codebase

### Before opening or finishing a PR

- Run the whole suite locally: `npm run lint && npm run typecheck && npm test && npm run build && npm run e2e`. All of it, not only the specs you touched.
- A PR is done only when its GitHub CI checks are green. Do not report a PR as ready while checks are failing or pending.
- Fix flaky tests at their cause (wait for layout to settle, pin the clock). Never skip, disable or loosen a test to get green, and never push empty commits to re-run CI.
- Keep PRs small and focused, one feature or fix each. Cleanup/refactor PRs must not change any test file (unit or e2e), so the unchanged tests prove nothing broke.
- Update `docs/design.md` (and the README feature list when user-visible) in the same PR as the behaviour change.

### Tests

- Tests must not depend on today's date or the time of day. Zico sleeps 00:00–06:00 and dresses up in December, so anything showing Zico, the weekly goal or Home needs a pinned clock: screen tests use `daytimeClock()` in `screens.test.tsx`; e2e specs use `page.clock.setSystemTime(...)` / `page.clock.install(...)` at midday on a fixed date. Repositories take a `Clock`; pass one instead of calling `new Date()` in logic.
- Never hit live services from tests. Open Library is answered by recorded responses in `src/sources/openlibrary/__fixtures__` (unit: `fixtureFetch`; e2e: `e2e/fixtures.ts` route stubs); Wikidata by fixtures in `src/sources/series/__fixtures__`; Google Books by sample responses in `src/sources/googlebooks/__fixtures__` (`googleBooksFixtureFetch`; it is off in e2e because no key is saved). Import `test`/`expect` from `e2e/fixtures.ts` in new e2e specs.
- Unit tests sit next to the code (`*.test.ts(x)`). Pure logic belongs in `domain/` with a unit test; screen behaviour in `screens.test.tsx` or an e2e spec.
- e2e runs on a phone-sized Chromium (Pixel 7, `Europe/Copenhagen`, `en-GB`) with the service worker blocked. Specs that open a Profile section must first open the right Profile tab.

### Stored data

- Changing what is stored: add a new `this.version(n)` in `db/schema.ts` (never edit old versions), bump `BACKUP_VERSION` and handle older files in `restoreBackup` when a table is added, update the CSV export if relevant, the demo sample data, and the Schema/Storage sections of the design doc. A new optional field on an existing record needs no version bump but must tolerate being absent.
- Never rename a settings key or a stored field; old databases and backups still use them. New keys go in `src/domain/settings.ts`.
- Demo mode must never touch the real `readhound` database. `seedDemo()` refuses other database names; keep it that way. Demo-only features read their settings from the demo database only. The danger zone is hidden in demo mode.
- Every write to IndexedDB goes through `db/` (repositories, `putSetting`, import/backup modules), so multi-table changes stay transactional. UI code may read tables inside `useLiveQuery`, but prefer the existing hooks and read models (`useLibrary`, `useStatsModel`, `useSetting`, `db/queries.ts`).

### UI

- Every user-facing string goes in `src/i18n/en.ts` and is used via `t`; no hard-coded text in components.
- New Profile sections go into one of the tabs in `src/ui/profile/` (Goals, Books, Look, Data, About); link to them with `profileLink(tab)`.
- Dialogs opened from inside a themed `.surface` card must render through a portal on `document.body` (`createPortal`). Aurora's backdrop blur and transforms otherwise trap `position: fixed`.
- Use the semantic theme utilities and tokens instead of fixed colours, and check new UI in all six themes, light and dark, at phone width.
- Chart colours come from `--chart-1..5` in theme order. If you change a palette or its rotation, re-check the colours for contrast and distinctness on the theme's light and dark surfaces and keep the table/text alternative.
- Respect `prefers-reduced-motion` for every animation (Motion's reduced-motion handling or a CSS media query).
- Adding one book by hand calls `celebrateNewBook()` (confetti + barking beagle). Bulk operations (Goodreads import, backup restore) must not call it per book; once at the end at most. Achievement toasts during bulk work are held back with `setAchievementsQuiet` (`ui/achievements/quiet.ts`).
- Display formatting of numbers, days, months, languages and countries goes through `src/ui/format.ts`.

### Repository and deployment

- Keep repository text (code comments, docs, tests, commit messages) free of personal names and process notes: no "X asked for", no references to chat sessions, threads or PR conversations. The README's "A note from me" section is the one intended exception; it must stay word for word in sync with the landing page note (`landing.story` in `src/landing/copy.ts`). Do not edit either without being asked.
- Do not change GitHub repository settings (Pages, custom domain, branch protection, secrets). Only change files in the repo.
- The site is served at the root of `readhound.app`; `BASE_PATH` can override the base for sub-path hosting. The app stays at `/` so installed PWAs and deep links keep working; the landing page is `/welcome/`. Unknown paths are served by `404.html` (a copy of the app shell).
- Visit counting only runs when `VITE_GOATCOUNTER_ENDPOINT` is set (deploy workflow), and never on localhost, automated browsers or demo mode. Do not add other analytics or send library data anywhere.

### Cloud sandbox limits

Cloud sandboxes cannot reach archive.org (where Open Library covers redirect), gutenberg.org or Wikidata. Covers will not load in screenshots there (use stand-ins and say so), `npm run verify-quotes` uses the GITenberg raw mirror, and Wikidata behaviour is only covered by fixtures. Tests never need these hosts.
