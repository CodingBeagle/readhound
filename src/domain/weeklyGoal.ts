/**
 * Weekly pages goal (design doc, Weekly pages goal): a target of pages per
 * week, Monday to Sunday, counted from the same pages-per-date as every other
 * stat. Pure, so the rules can be tested against a fixed model and date.
 */
import { addDays, daysBetween, weekdayOf } from './stats/calendar'
import type { StatsModel } from './stats/model'

/** Settings key holding the weekly target as a whole number of pages. */
export const SETTING_WEEKLY_PAGES_GOAL = 'weeklyPagesGoal'
export const WEEKLY_GOAL_MAX = 10_000
/** One-tap targets offered when no goal is set yet. */
export const WEEKLY_GOAL_PRESETS = [100, 200, 350, 500] as const

/**
 * How far along the week is, in bands the progress bar and the buddy react to:
 * none (0 pages), started (< 25 %), going (< 50 %), halfway (< 75 %),
 * close (< 90 %), almost (< 100 %), done (≥ 100 %), beyond (≥ 150 %).
 */
export const WEEKLY_BANDS = ['none', 'started', 'going', 'halfway', 'close', 'almost', 'done', 'beyond'] as const
export type WeeklyBand = (typeof WEEKLY_BANDS)[number]

export interface WeekDay {
  date: string
  pages: number
}

export interface WeeklyProgress {
  target: number
  pages: number
  /** pages / target, not capped. */
  share: number
  remaining: number
  band: WeeklyBand
  /** 0 (nothing yet) to 5 (goal reached): how intense the bar looks. */
  intensity: 0 | 1 | 2 | 3 | 4 | 5
  /** Monday of this week. */
  from: string
  /** Sunday of this week. */
  to: string
  /** Days left in the week, today included (Monday 7 … Sunday 1). */
  daysLeft: number
  /** Pages a day still needed to reach the goal, rounded up; 0 when reached. */
  perDayNeeded: number
  /** The date the goal was reached, when it was. */
  reachedOn?: string
  days: WeekDay[]
}

/** The Monday that starts the week holding `date`. */
export const weekStartOf = (date: string) => addDays(date, -weekdayOf(date))

/** Reads a stored setting value as a valid target, or undefined. */
export function parseWeeklyGoal(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(n)) return undefined
  const whole = Math.round(n)
  return whole > 0 ? Math.min(whole, WEEKLY_GOAL_MAX) : undefined
}

export function bandFor(share: number, pages: number): WeeklyBand {
  if (pages <= 0) return 'none'
  if (share >= 1.5) return 'beyond'
  if (share >= 1) return 'done'
  if (share >= 0.9) return 'almost'
  if (share >= 0.75) return 'close'
  if (share >= 0.5) return 'halfway'
  if (share >= 0.25) return 'going'
  return 'started'
}

const INTENSITY: Record<WeeklyBand, WeeklyProgress['intensity']> = {
  none: 0,
  started: 1,
  going: 2,
  halfway: 3,
  close: 4,
  almost: 4,
  done: 5,
  beyond: 5,
}

export function weeklyProgress(model: Pick<StatsModel, 'pagesByDate'>, target: number, today: string): WeeklyProgress {
  const from = weekStartOf(today)
  const to = addDays(from, 6)
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i)
    return { date, pages: date <= today ? (model.pagesByDate.get(date) ?? 0) : 0 }
  })
  let pages = 0
  let reachedOn: string | undefined
  for (const d of days) {
    pages += d.pages
    if (reachedOn === undefined && d.pages > 0 && pages >= target) reachedOn = d.date
  }
  const share = target > 0 ? pages / target : 0
  const band = bandFor(share, pages)
  const remaining = Math.max(0, target - pages)
  const daysLeft = daysBetween(today, to) + 1
  return {
    target,
    pages,
    share,
    remaining,
    band,
    intensity: INTENSITY[band],
    from,
    to,
    daysLeft,
    perDayNeeded: remaining === 0 ? 0 : Math.ceil(remaining / daysLeft),
    reachedOn,
    days,
  }
}

// ---------- Goal history and streaks ----------

/**
 * Settings key holding when the weekly target changed, so every past week is
 * judged by the goal that applied to it (raising the goal never takes back a
 * streak). Each entry starts on a Monday; `null` means the goal was removed.
 */
export const SETTING_WEEKLY_GOAL_HISTORY = 'weeklyPagesGoalHistory'

export interface WeeklyGoalChange {
  /** Monday of the first week the target applied to. */
  from: string
  target: number | null
}

/** Reads the stored history, dropping anything malformed, oldest first. */
export function parseWeeklyGoalHistory(value: unknown): WeeklyGoalChange[] {
  if (!Array.isArray(value)) return []
  const out: WeeklyGoalChange[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { from, target } = item as { from?: unknown; target?: unknown }
    if (typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from)) continue
    out.push({ from, target: target === null ? null : (parseWeeklyGoal(target) ?? null) })
  }
  return out.sort((a, b) => a.from.localeCompare(b.from))
}

/**
 * The history after the target is set (or removed) during the week of
 * `today`. A change in the same week replaces that week's entry. When there
 * is no history yet but an older goal is known, it is kept for the weeks
 * before, so they stay judged by it.
 */
export function withWeeklyGoalChange(history: readonly WeeklyGoalChange[], previous: number | undefined, target: number | undefined, today: string): WeeklyGoalChange[] {
  const from = weekStartOf(today)
  const base = history.length === 0 && previous !== undefined ? [{ from: addDays(from, -7), target: previous }] : [...history]
  const kept = base.filter((c) => c.from < from)
  return [...kept, { from, target: target ?? null }]
}

/**
 * The target that applied to the week starting `monday`: the latest change on
 * or before it. Weeks before the first change use the first goal set, so
 * reading logged before a goal existed still counts. Without any history,
 * the current goal applies to every week.
 */
export function weeklyGoalFor(monday: string, history: readonly WeeklyGoalChange[], current: number | undefined): number | undefined {
  if (history.length === 0) return current
  let applied: WeeklyGoalChange = history[0]!
  for (const change of history) if (change.from <= monday) applied = change
  return applied.target ?? undefined
}

export interface ReachedWeek {
  /** Monday of the week. */
  from: string
  target: number
  /** The day the week's pages reached the target. */
  reachedOn: string
}

/** Every week whose pages reached the target that applied to it, oldest first. */
export function reachedWeeks(pagesByDate: ReadonlyMap<string, number>, goalFor: (monday: string) => number | undefined): ReachedWeek[] {
  const weeks = new Map<string, [string, number][]>()
  for (const [date, pages] of pagesByDate) {
    if (pages <= 0) continue
    const monday = weekStartOf(date)
    const list = weeks.get(monday) ?? []
    list.push([date, pages])
    weeks.set(monday, list)
  }
  const out: ReachedWeek[] = []
  for (const monday of [...weeks.keys()].sort()) {
    const target = goalFor(monday)
    if (target === undefined) continue
    let total = 0
    for (const [date, pages] of weeks.get(monday)!.sort(([a], [b]) => a.localeCompare(b))) {
      total += pages
      if (total >= target) {
        out.push({ from: monday, target, reachedOn: date })
        break
      }
    }
  }
  return out
}

/**
 * Weeks in a row the goal was reached, up to the week of `today`. This week
 * keeps the streak alive while it is still under way, so a streak only breaks
 * once a whole week has passed without reaching the goal.
 */
export function currentWeeklyStreak(weeks: readonly ReachedWeek[], today: string): number {
  const thisWeek = weekStartOf(today)
  const reached = new Set(weeks.map((w) => w.from))
  let monday = reached.has(thisWeek) ? thisWeek : addDays(thisWeek, -7)
  let run = 0
  while (reached.has(monday)) {
    run++
    monday = addDays(monday, -7)
  }
  return run
}
