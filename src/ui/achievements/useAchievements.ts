import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'

import { useServices } from '@/app/services'
import { useStatsModel } from '@/ui/hooks/useStats'
import { today as todayOf } from '@/db/clock'
import { achievements, type AchievementSummary } from '@/domain/achievements'
import { useWeeklyGoalHistory } from '@/ui/hooks/useWeeklyGoal'

/** Every achievement, live as reading is logged. `undefined` while loading. */
export function useAchievements(): AchievementSummary | undefined {
  const { db, clock } = useServices()
  const model = useStatsModel()
  const goals = useLiveQuery(() => db.goals.toArray(), [db])
  const series = useLiveQuery(async () => {
    const [list, members] = await Promise.all([db.series.toArray(), db.seriesMembers.toArray()])
    return { series: list, members }
  }, [db])
  const weeklyGoal = useWeeklyGoalHistory()
  const today = todayOf(clock)
  return useMemo(
    () =>
      model && goals && series && weeklyGoal
        ? achievements({ model, goals, series, weekly: { current: weeklyGoal.current, history: weeklyGoal.history, today } })
        : undefined,
    [model, goals, series, weeklyGoal, today],
  )
}
