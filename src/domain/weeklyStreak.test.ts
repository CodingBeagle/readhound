import { achievements, weeklyStreakTier } from './achievements'
import { buildStatsModel } from './stats'
import type { StatsModel } from './stats/model'
import { addDays } from './stats/calendar'
import { currentWeeklyStreak, parseWeeklyGoalHistory, reachedWeeks, weeklyGoalFor, withWeeklyGoalChange, type WeeklyGoalChange } from './weeklyGoal'

const empty = buildStatsModel({ entries: [], editions: [], works: [], authors: [], reads: [], sessions: [], categories: [] })
/** A model whose only data is pages per date. */
const withPages = (pages: Record<string, number>): StatsModel => ({ ...empty, pagesByDate: new Map(Object.entries(pages)) })

/** Monday 2026-01-05 plus `week` weeks, plus `day` days. */
const day = (week: number, d = 0) => addDays('2026-01-05', week * 7 + d)

/** 100 pages on the Wednesday of each listed week. */
const weeksOf = (...weeks: number[]) => Object.fromEntries(weeks.map((w) => [day(w, 2), 100]))

const ladder = (pages: Record<string, number>, weekly: { current?: number; history?: WeeklyGoalChange[]; today?: string }) =>
  achievements({ model: withPages(pages), goals: [], weekly: { current: weekly.current, history: weekly.history ?? [], today: weekly.today ?? day(30) } })

const unlockedSteps = (summary: ReturnType<typeof ladder>) => summary.weekly.steps.filter((s) => s.unlocked).map((s) => s.weeks)

describe('weekly goal streak achievements', () => {
  it('unlocks the first step the first week the goal is reached', () => {
    const summary = ladder({ [day(0, 1)]: 60, [day(0, 3)]: 50 }, { current: 100 })
    expect(unlockedSteps(summary)).toEqual([1])
    expect(summary.weekly.steps[0]).toMatchObject({ unlocked: true, unlockedOn: day(0, 3), tier: 'bronze' })
    expect(summary.unlocks.find((u) => u.id === 'weeklyStreak:1')).toMatchObject({ achievement: 'weeklyStreak', step: 1, points: 10 })
  })

  it('needs a goal and enough pages in one Monday–Sunday week', () => {
    expect(unlockedSteps(ladder(weeksOf(0), {}))).toEqual([])
    expect(ladder(weeksOf(0), {}).weekly.goalSet).toBe(false)
    // 60 on Sunday and 60 on the next Monday are two different weeks.
    expect(unlockedSteps(ladder({ [day(0, 6)]: 60, [day(1, 0)]: 60 }, { current: 100 }))).toEqual([])
  })

  it('counts weeks in a row up to ten, each step on the day its week was reached', () => {
    const summary = ladder(weeksOf(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11), { current: 100 })
    expect(unlockedSteps(summary)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(summary.weekly.steps[2]!.unlockedOn).toBe(day(2, 2))
    expect(summary.weekly.steps[9]).toMatchObject({ unlockedOn: day(9, 2), tier: 'platinum' })
    expect(summary.weekly.best).toBe(12)
    expect(summary.weekly.next).toBeUndefined()
  })

  it('starts again after a missed week but keeps the steps already earned', () => {
    // Weeks 0–2 in a row, week 3 missed, then weeks 4–5.
    const summary = ladder(weeksOf(0, 1, 2, 4, 5), { current: 100, today: day(5, 4) })
    expect(unlockedSteps(summary)).toEqual([1, 2, 3])
    expect(summary.weekly).toMatchObject({ best: 3, current: 2, weeksReached: 5, next: { weeks: 4 } })
    // Two weeks into the new run is not a new 2-week step: it was earned in week 1.
    expect(summary.weekly.steps[1]!.unlockedOn).toBe(day(1, 2))
    // Weeks 4–7 make a new run of four.
    expect(unlockedSteps(ladder(weeksOf(0, 1, 2, 4, 5, 6, 7), { current: 100 }))).toEqual([1, 2, 3, 4])
  })

  it('a week short of the goal breaks the run', () => {
    const pages = { ...weeksOf(0, 2), [day(1, 2)]: 99 }
    expect(unlockedSteps(ladder(pages, { current: 100 }))).toEqual([1])
  })

  it('judges each week by the goal that applied to it', () => {
    // 100 pages a week. The goal was 80 until week 3, then raised to 150.
    const history: WeeklyGoalChange[] = [
      { from: day(0), target: 80 },
      { from: day(3), target: 150 },
    ]
    const summary = ladder(weeksOf(0, 1, 2, 3, 4), { current: 150, history })
    expect(unlockedSteps(summary)).toEqual([1, 2, 3])
    expect(summary.weekly.weeksReached).toBe(3)
    // With only today's goal of 150 nothing would count, so raising it takes nothing back.
    expect(unlockedSteps(ladder(weeksOf(0, 1, 2), { current: 150 }))).toEqual([])
  })

  it('weeks while the goal was removed do not count', () => {
    const history: WeeklyGoalChange[] = [
      { from: day(0), target: 100 },
      { from: day(1), target: null },
      { from: day(2), target: 100 },
    ]
    expect(unlockedSteps(ladder(weeksOf(0, 1, 2), { current: 100, history }))).toEqual([1])
  })

  it('keeps the current run alive during an unfinished week', () => {
    const weeks = reachedWeeks(withPages(weeksOf(0, 1, 2)).pagesByDate, () => 100)
    expect(currentWeeklyStreak(weeks, day(2, 5))).toBe(3) // this week reached
    expect(currentWeeklyStreak(weeks, day(3, 1))).toBe(3) // this week under way
    expect(currentWeeklyStreak(weeks, day(4, 0))).toBe(0) // last week missed
  })

  it('adds the steps to points and the total', () => {
    const none = ladder({}, { current: 100 })
    const all = ladder(weeksOf(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), { current: 100 })
    const weeklyPoints = all.unlocks.filter((u) => u.achievement === 'weeklyStreak').reduce((sum, u) => sum + u.points, 0)
    expect(weeklyPoints).toBe(3 * 10 + 3 * 25 + 3 * 50 + 100)
    expect(all.total).toBe(none.total)
    expect(none.weekly.steps).toHaveLength(10)
    expect([1, 3, 4, 6, 7, 9, 10].map(weeklyStreakTier)).toEqual(['bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'platinum'])
  })
})

describe('weekly goal history', () => {
  it('uses the latest change on or before a week, the first goal before any change, else the current goal', () => {
    const history: WeeklyGoalChange[] = [
      { from: '2026-11-02', target: 200 },
      { from: '2026-11-16', target: 300 },
    ]
    expect(weeklyGoalFor('2026-10-05', history, 300)).toBe(200)
    expect(weeklyGoalFor('2026-11-09', history, 300)).toBe(200)
    expect(weeklyGoalFor('2026-11-16', history, 300)).toBe(300)
    expect(weeklyGoalFor('2026-11-23', [], 250)).toBe(250)
  })

  it('records a change from the Monday of this week, replacing a change made earlier the same week', () => {
    const first = withWeeklyGoalChange([], undefined, 200, '2026-11-26')
    expect(first).toEqual([{ from: '2026-11-23', target: 200 }])
    expect(withWeeklyGoalChange(first, 200, 250, '2026-11-28')).toEqual([{ from: '2026-11-23', target: 250 }])
    expect(withWeeklyGoalChange(first, 200, 300, '2026-12-02')).toEqual([
      { from: '2026-11-23', target: 200 },
      { from: '2026-11-30', target: 300 },
    ])
    expect(withWeeklyGoalChange(first, 200, undefined, '2026-12-02').at(-1)).toEqual({ from: '2026-11-30', target: null })
  })

  it('keeps a goal set before history existed for the weeks before the change', () => {
    expect(withWeeklyGoalChange([], 150, 300, '2026-12-02')).toEqual([
      { from: '2026-11-23', target: 150 },
      { from: '2026-11-30', target: 300 },
    ])
  })

  it('reads the stored history defensively', () => {
    expect(parseWeeklyGoalHistory('nope')).toEqual([])
    expect(
      parseWeeklyGoalHistory([{ from: '2026-11-30', target: 300 }, { from: 'bad', target: 1 }, null, { from: '2026-11-23', target: null }, { from: '2026-11-16', target: 'x' }]),
    ).toEqual([
      { from: '2026-11-16', target: null },
      { from: '2026-11-23', target: null },
      { from: '2026-11-30', target: 300 },
    ])
  })
})
