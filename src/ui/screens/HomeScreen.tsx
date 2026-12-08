import { useLiveQuery } from 'dexie-react-hooks'
import { Compass, Flame } from 'lucide-react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { booksRead, currentStreak, goalPace, openReadForecast, pagesRead, periodFor, reviewYears } from '@/domain/stats'
import { t } from '@/i18n'
import { BeagleBuddy } from '@/ui/brand/BeagleBuddy'
import { HoundLogo } from '@/ui/brand/HoundLogo'
import { ReadingBookItem } from '@/ui/books/ReadingBookItem'
import { Button } from '@/ui/components/ui/button'
import { useLibrary } from '@/ui/hooks/useLibrary'
import { useStatsModel } from '@/ui/hooks/useStats'
import { useWeeklyGoal } from '@/ui/hooks/useWeeklyGoal'
import { BackupReminder } from '@/ui/layout/BackupReminder'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { GoalPaceBar } from '@/ui/stats/GoalPaceBar'
import { LevelCard } from '@/ui/achievements/LevelCard'
import { useAchievements } from '@/ui/achievements/useAchievements'
import { NextInSeries } from '@/ui/series/NextInSeries'
import { HomePicks } from '@/ui/recommendations/HomePicks'
import { WeeklyGoalCard } from '@/ui/weekly/WeeklyGoalCard'
import { HomeChallenges } from '@/ui/challenges/HomeChallenges'
import { WrappedCard } from '@/ui/wrapped/WrappedCard'
import { PagesReadCard } from '@/ui/pagesRead/PagesReadCard'
import { PostcardMailCard } from '@/ui/postcards/PostcardMailCard'
import { WorldMapCard } from '@/ui/worldMap/WorldMapCard'
import { DreamCard } from '@/ui/dreams/DreamCard'

export function HomeScreen() {
  const books = useLibrary()
  const reading = books?.filter((b) => b.entry.status === 'reading')
  const model = useStatsModel()
  const { db, clock } = useServices()
  const today = todayOf(clock)
  const year = Number(today.slice(0, 4))
  const goal = useLiveQuery(() => db.goals.get(year), [db, year])
  const achievements = useAchievements()
  const streak = model ? currentStreak(model, today) : undefined
  // With a weekly goal the books being read live in its card, where logging
  // a page fills the week, so the separate list would only repeat them.
  const weeklyGoal = useWeeklyGoal()
  const readingInCard = typeof weeklyGoal === 'number'

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        {/* Phones have no sidebar, so Home carries the brand. */}
        <div className="title flex items-center gap-2.5 text-lg md:hidden">
          <HoundLogo className="size-9 drop-shadow-sm" />
          {t.appName}
        </div>
        {/* The tour is a separate page, so a full page load, not a router link. */}
        <a
          href={`${import.meta.env.BASE_URL}welcome/`}
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Compass aria-hidden className="size-3.5 text-primary" />
          {t.screens.home.tour}
        </a>
      </div>
      <BackupReminder />
      <BeagleBuddy className="mb-5" />
      {/* In the morning Zico tells what he dreamt last night. */}
      <DreamCard className="mb-5" />
      {/* December is Wrapped season: Zico invites the reader to watch this year's story. */}
      {model && today.slice(5, 7) === '12' && reviewYears(model).includes(year) && <WrappedCard year={year} className="mb-5" />}
      <PostcardMailCard className="mb-5" />
      {reading && <WeeklyGoalCard reading={reading} className="mb-5" />}
      {books && books.length > 0 && <PagesReadCard className="mb-5" />}
      {model && (streak?.length || goal) ? (
        <div className="animate-rise mb-5 flex flex-col gap-3 surface p-4">
          {streak !== undefined && streak.length > 0 && (
            <p className="flex items-center gap-2 text-sm font-medium">
              <Flame aria-hidden className="animate-flicker size-5 text-orange-500" />
              {t.screens.home.streak(streak.length)}
            </p>
          )}
          {goal?.targetBooks !== undefined && <GoalPaceBar pace={goalPace(goal.targetBooks, booksRead(model, periodFor('this_year', today)).total, year, today)} unit="books" />}
          {goal?.targetPages !== undefined && <GoalPaceBar pace={goalPace(goal.targetPages, pagesRead(model, periodFor('this_year', today)), year, today)} unit="pages" />}
        </div>
      ) : null}
      <HomeChallenges className="mb-5" />
      {!readingInCard && (
        <>
          <ScreenHeader title={t.screens.home.title} />
          {reading && reading.length === 0 && (
            <EmptyState>
              <p className="mb-3">{t.screens.home.empty}</p>
              <Button asChild variant="outline">
                <Link to="/library?find=">{t.screens.home.findBook}</Link>
              </Button>
            </EmptyState>
          )}
          <ul className="stagger tint-cycle flex flex-col gap-4">
            {reading?.map((book) => (
              <li key={book.entry.id} className="surface p-4">
                <ReadingBookItem book={book} forecast={openReadForecast(model, book.entry.id, today)} />
              </li>
            ))}
          </ul>
        </>
      )}
      <NextInSeries className="mt-6" />
      <WorldMapCard className="mt-6" />
      <HomePicks className="mt-6" />
      {achievements && <LevelCard summary={achievements} className="animate-rise mt-6" />}
    </>
  )
}
