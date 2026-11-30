import { Pencil, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import type { BookView } from '@/domain/bookView'
import { openReadForecast, type StatsModel } from '@/domain/stats'
import { WEEKLY_GOAL_MAX, WEEKLY_GOAL_PRESETS, weeklyProgress, type WeeklyProgress } from '@/domain/weeklyGoal'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { ReadingBookItem } from '@/ui/books/ReadingBookItem'
import { Button } from '@/ui/components/ui/button'
import { Input } from '@/ui/components/ui/input'
import { useSetWeeklyGoal, useWeeklyGoal } from '@/ui/hooks/useWeeklyGoal'
import { useStatsModel } from '@/ui/hooks/useStats'
import { CountUp } from '@/ui/motion/CountUp'
import { formatNumber } from '@/ui/stats/format'

import { WeeklyGoalBar } from './WeeklyGoalBar'

const w = t.screens.weekly
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

/**
 * Home card for the weekly pages goal (design doc, Weekly pages goal): set a
 * goal in one tap, see the week fill up, and log the page you are on in each
 * book being read: the pages since the last log count towards the week.
 */
export function WeeklyGoalCard({ reading, className }: { reading: readonly BookView[]; className?: string }) {
  const target = useWeeklyGoal()
  const model = useStatsModel()
  const { clock } = useServices()
  const today = todayOf(clock)
  const [editing, setEditing] = useState(false)
  const week = useMemo(() => (model && target ? weeklyProgress(model, target, today) : undefined), [model, target, today])

  if (target === undefined || !model) return null
  if (target === null || editing)
    return (
      <section aria-label={w.label} data-testid="weekly-goal" data-perch="dragon" className={cn('animate-rise surface p-4', className)}>
        <GoalPicker current={target ?? undefined} onDone={() => setEditing(false)} />
      </section>
    )
  if (!week) return null

  return (
    <section aria-label={w.label} data-testid="weekly-goal" data-band={week.band} data-perch="dragon" className={cn('animate-rise flex flex-col gap-3 surface p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Target aria-hidden className="size-4" />
            {w.title}
          </h2>
          <p className="title text-2xl tabular-nums" data-testid="weekly-pages">
            <CountUp value={formatNumber(week.pages)} />
            <span className="text-base font-medium text-muted-foreground"> / {formatNumber(week.target)} pages</span>
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label={w.edit} onClick={() => setEditing(true)}>
          <Pencil className="size-4" />
        </Button>
      </div>
      <WeeklyGoalBar week={week} />
      <div className="flex items-center justify-between gap-2 text-sm">
        <StatusLine week={week} />
        <DayStrip week={week} today={today} />
      </div>
      <ReadingNow reading={reading} model={model} today={today} />
    </section>
  )
}

function StatusLine({ week }: { week: WeeklyProgress }) {
  if (week.share >= 1)
    return (
      <span key="reached" className="animate-pop font-semibold text-[var(--goal-fill)]">
        {week.pages > week.target ? `${w.reached} ${w.beyond(formatNumber(week.pages - week.target))}` : w.reached}
      </span>
    )
  return (
    <span className="text-muted-foreground">
      {w.toGo(formatNumber(week.remaining), week.daysLeft)}
      {week.daysLeft > 1 && week.pages > 0 && <span className="hidden sm:inline">, {w.perDay(formatNumber(week.perDayNeeded))}</span>}
    </span>
  )
}

/** Monday to Sunday, a dot per day that fills on days with reading. */
function DayStrip({ week, today }: { week: WeeklyProgress; today: string }) {
  return (
    <ol className="flex shrink-0 gap-1" aria-label={w.title}>
      {week.days.map((d, i) => (
        <li
          key={d.date}
          title={w.dayLabel(DAY_NAMES[i]!, d.pages)}
          aria-label={w.dayLabel(DAY_NAMES[i]!, d.pages)}
          className={cn(
            'grid size-6 place-items-center rounded-full text-[10px] font-semibold',
            d.pages > 0 ? 'fill-bar text-white' : 'bg-muted text-muted-foreground',
            d.date === today && 'ring-2 ring-ring/60 ring-offset-1 ring-offset-card',
            d.date > today && 'opacity-50',
          )}
        >
          {DAY_LETTERS[i]}
        </li>
      ))}
    </ol>
  )
}

/** Choose or change the weekly target: one-tap presets or any number. */
function GoalPicker({ current, onDone }: { current?: number; onDone: () => void }) {
  const setGoal = useSetWeeklyGoal()
  const [value, setValue] = useState(current?.toString() ?? '')
  const [error, setError] = useState<string>()

  const save = async (n: number | undefined) => {
    await setGoal(n)
    onDone()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const n = Number(value)
    if (!value.trim() || !(n > 0)) return setError(w.invalidGoal)
    void save(n)
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="flex items-center gap-1.5 font-semibold">
          <Target aria-hidden className="size-4 text-[var(--goal-fill)]" />
          {w.setTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{w.setIntro}</p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {WEEKLY_GOAL_PRESETS.map((n) => (
          <Button key={n} variant={current === n ? 'default' : 'outline'} onClick={() => void save(n)} aria-label={`${n} pages a week`}>
            {w.preset(n)}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="flex items-end gap-2">
        <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
          {w.custom}
          <Input
            inputMode="numeric"
            value={value}
            max={WEEKLY_GOAL_MAX}
            aria-invalid={Boolean(error)}
            onChange={(e) => {
              setError(undefined)
              setValue(e.target.value.replace(/\D/g, ''))
            }}
          />
        </label>
        <Button type="submit">{w.set}</Button>
        {current !== undefined && (
          <Button type="button" variant="ghost" onClick={onDone}>
            {t.common.cancel}
          </Button>
        )}
      </form>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {current !== undefined && (
        <Button variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => void save(undefined)}>
          {w.remove}
        </Button>
      )}
    </div>
  )
}

/**
 * The books being read, each with its "I'm on page" log. Logging the current
 * page adds a session from the last page, so the week adds up by itself and
 * there is no separate count to keep. With nothing on the go it points to the library.
 */
function ReadingNow({ reading, model, today }: { reading: readonly BookView[]; model: StatsModel; today: string }) {
  if (reading.length === 0)
    return (
      <div className="flex items-center justify-between gap-2 rounded-md bg-muted p-2.5 text-sm">
        <span className="text-muted-foreground">{w.noBook}</span>
        <Button asChild size="sm" variant="outline">
          <Link to="/library">{w.startBook}</Link>
        </Button>
      </div>
    )
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <h3 className="text-sm font-semibold">{w.reading}</h3>
      <ul className="flex flex-col gap-4" aria-label={w.reading}>
        {reading.map((book) => (
          <li key={book.entry.id} data-testid="weekly-book" className="[&+&]:border-t [&+&]:border-border [&+&]:pt-4">
            <ReadingBookItem compact book={book} forecast={openReadForecast(model, book.entry.id, today)} />
          </li>
        ))}
      </ul>
    </div>
  )
}
