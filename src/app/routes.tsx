import { lazy, Suspense } from 'react'
import type { RouteObject } from 'react-router'

import { HoundLoader } from '@/ui/brand/HoundLoader'
import { AppShell } from '@/ui/layout/AppShell'
import { AchievementsScreen } from '@/ui/screens/AchievementsScreen'
import { AddBookScreen } from '@/ui/screens/AddBookScreen'
import { BookScreen } from '@/ui/screens/BookScreen'
import { ChallengeEditScreen } from '@/ui/screens/ChallengeEditScreen'
import { ChallengeScreen } from '@/ui/screens/ChallengeScreen'
import { ChallengesScreen } from '@/ui/screens/ChallengesScreen'
import { DemoScreen } from '@/ui/screens/DemoScreen'
import { DreamJournalScreen } from '@/ui/screens/DreamJournalScreen'
import { ForYouScreen } from '@/ui/screens/ForYouScreen'
import { GenreBackfillScreen } from '@/ui/screens/GenreBackfillScreen'
import { GoodreadsImportScreen } from '@/ui/screens/GoodreadsImportScreen'
import { IsbnLookupScreen } from '@/ui/screens/IsbnLookupScreen'
import { HomeScreen } from '@/ui/screens/HomeScreen'
import { LibraryScreen } from '@/ui/screens/LibraryScreen'
import { ManualEntryScreen } from '@/ui/screens/ManualEntryScreen'
import { NewChallengeScreen } from '@/ui/screens/NewChallengeScreen'
import { NotFoundScreen } from '@/ui/screens/NotFoundScreen'
import { ProfileScreen } from '@/ui/screens/ProfileScreen'
import { QuoteLibraryScreen } from '@/ui/screens/QuoteLibraryScreen'
import { SearchScreen, SearchWorkRedirect } from '@/ui/screens/SearchScreen'
import { SeriesListScreen } from '@/ui/screens/SeriesListScreen'
import { SeriesScreen } from '@/ui/screens/SeriesScreen'
import { WardrobeScreen } from '@/ui/screens/WardrobeScreen'
import { WorkScreen } from '@/ui/screens/WorkScreen'
import { WorldMapScreen } from '@/ui/screens/WorldMapScreen'

// The stats screen carries the chart libraries, so it loads on first visit only.
const StatsScreen = lazy(() => import('@/ui/screens/StatsScreen').then((m) => ({ default: m.StatsScreen })))

// Zico's Wrapped, the year in review, carries its animations and share card, so it loads on first visit only.
const WrappedScreen = lazy(() => import('@/ui/wrapped/WrappedScreen').then((m) => ({ default: m.WrappedScreen })))

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'search', element: <SearchScreen /> },
      { path: 'search/work/:workId', element: <SearchWorkRedirect /> },
      { path: 'add', element: <AddBookScreen /> },
      { path: 'add/manual', element: <ManualEntryScreen /> },
      { path: 'add/isbn/:isbn', element: <IsbnLookupScreen /> },
      { path: 'book/:entryId', element: <BookScreen /> },
      { path: 'book/:entryId/quotes', element: <QuoteLibraryScreen /> },
      { path: 'library', element: <LibraryScreen /> },
      { path: 'library/work/:workId', element: <WorkScreen /> },
      { path: 'series', element: <SeriesListScreen /> },
      { path: 'series/:seriesId', element: <SeriesScreen /> },
      {
        path: 'stats/year/:year',
        element: (
          <Suspense fallback={<HoundLoader />}>
            <WrappedScreen />
          </Suspense>
        ),
      },
      // Pages read draws its charts with the same chart library as Stats, so it loads on first visit only.
      { path: 'stats/pages', lazy: async () => ({ Component: (await import('@/ui/screens/PagesReadScreen')).PagesReadScreen }) },
      {
        path: 'stats',
        element: (
          <Suspense fallback={<HoundLoader />}>
            <StatsScreen />
          </Suspense>
        ),
      },
      // Zico's postcards draw their artwork and share card on demand, so they load on first visit only.
      { path: 'postcards', lazy: async () => ({ Component: (await import('@/ui/postcards/PostcardsScreen')).PostcardsScreen }) },
      { path: 'postcards/:readId', lazy: async () => ({ Component: (await import('@/ui/postcards/PostcardScreen')).PostcardScreen }) },
      { path: 'profile', element: <ProfileScreen /> },
      { path: 'achievements', element: <AchievementsScreen /> },
      { path: 'challenges', element: <ChallengesScreen /> },
      { path: 'challenges/new', element: <NewChallengeScreen /> },
      { path: 'challenges/create', element: <ChallengeEditScreen /> },
      { path: 'challenges/:challengeId', element: <ChallengeScreen /> },
      { path: 'challenges/:challengeId/edit', element: <ChallengeEditScreen /> },
      { path: 'wardrobe', element: <WardrobeScreen /> },
      { path: 'map', element: <WorldMapScreen /> },
      { path: 'dreams', element: <DreamJournalScreen /> },
      { path: 'for-you', element: <ForYouScreen /> },
      { path: 'genres/suggest', element: <GenreBackfillScreen /> },
      { path: 'import/goodreads', element: <GoodreadsImportScreen /> },
      { path: 'demo', element: <DemoScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
]
