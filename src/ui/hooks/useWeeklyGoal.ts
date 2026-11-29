import { useLiveQuery } from 'dexie-react-hooks'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import {
  parseWeeklyGoal,
  parseWeeklyGoalHistory,
  SETTING_WEEKLY_GOAL_HISTORY,
  SETTING_WEEKLY_PAGES_GOAL,
  withWeeklyGoalChange,
  type WeeklyGoalChange,
} from '@/domain/weeklyGoal'

/** The weekly pages target: a number, null when none is set, undefined while loading. */
export function useWeeklyGoal(): number | null | undefined {
  const { db } = useServices()
  return useLiveQuery(async () => parseWeeklyGoal((await db.settings.get(SETTING_WEEKLY_PAGES_GOAL))?.value) ?? null, [db])
}

/** The current target and when it changed, for the weekly streak. Undefined while loading. */
export function useWeeklyGoalHistory(): { current?: number; history: WeeklyGoalChange[] } | undefined {
  const { db } = useServices()
  return useLiveQuery(async () => {
    const [current, history] = await Promise.all([db.settings.get(SETTING_WEEKLY_PAGES_GOAL), db.settings.get(SETTING_WEEKLY_GOAL_HISTORY)])
    return { current: parseWeeklyGoal(current?.value), history: parseWeeklyGoalHistory(history?.value) }
  }, [db])
}

/** Saves the weekly target, and from which week it applies; undefined removes it. */
export function useSetWeeklyGoal() {
  const { db, clock } = useServices()
  return async (target: number | undefined) => {
    const valid = parseWeeklyGoal(target)
    await db.transaction('rw', db.settings, async () => {
      const [previous, history] = await Promise.all([db.settings.get(SETTING_WEEKLY_PAGES_GOAL), db.settings.get(SETTING_WEEKLY_GOAL_HISTORY)])
      const changes = withWeeklyGoalChange(parseWeeklyGoalHistory(history?.value), parseWeeklyGoal(previous?.value), valid, todayOf(clock))
      await db.settings.put({ key: SETTING_WEEKLY_GOAL_HISTORY, value: changes })
      if (valid === undefined) await db.settings.delete(SETTING_WEEKLY_PAGES_GOAL)
      else await db.settings.put({ key: SETTING_WEEKLY_PAGES_GOAL, value: valid })
    })
  }
}
