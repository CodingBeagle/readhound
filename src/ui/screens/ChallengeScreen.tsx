import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { useServices } from '@/app/services'
import { deleteChallenge, setManualTaskDone } from '@/db/challenges'
import type { TaskProgress } from '@/domain/challenges'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BackLink } from '@/ui/books/BackLink'
import { ChallengeBadge } from '@/ui/challenges/ChallengeBadge'
import { progressLine, ruleChips, stateLine, taskTitle, useLookups, windowLabel, type Lookups } from '@/ui/challenges/describe'
import { useChallenges } from '@/ui/challenges/useChallenges'
import { dayLabel } from '@/ui/format'
import { Button } from '@/ui/components/ui/button'
import { EmptyState } from '@/ui/layout/EmptyState'

const c = t.challenges

/** One challenge: its badge, window and every task with the books that counted (design doc, Reading challenges). */
export function ChallengeScreen() {
  const { challengeId } = useParams()
  const all = useChallenges()
  const lookups = useLookups()
  const { db, clock } = useServices()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  if (!all) return null
  const p = all.find((x) => x.challenge.id === challengeId)
  if (!p)
    return (
      <>
        <BackLink />
        <EmptyState>
          <p>{c.notFound}</p>
        </EmptyState>
      </>
    )
  const { challenge } = p
  const earned = p.state === 'complete'
  const hasRules = challenge.tasks.some((task) => task.kind === 'books' && Object.keys(task.criteria).length > 0)

  return (
    <>
      <BackLink />
      <header className="animate-rise mb-6 flex flex-col items-center gap-3 text-center" data-testid="challenge-header" data-state={p.state}>
        <ChallengeBadge icon={challenge.icon} colour={challenge.colour} earned={earned} share={p.share} size="lg" shine={earned} className="animate-pop" />
        <h1 className="title text-3xl">{challenge.name}</h1>
        {challenge.description && <p className="max-w-prose text-sm text-muted-foreground">{challenge.description}</p>}
        <p className="text-xs text-muted-foreground">{windowLabel(challenge)}</p>
        <p className={cn('rounded-full px-3 py-1 text-xs font-semibold', earned ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
          {p.state === 'complete' ? stateLine(p) : `${c.states[p.state]} · ${stateLine(p)}`}
        </p>
        <div className="flex w-full max-w-sm flex-col gap-1">
          <div
            className="h-2.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={progressLine(p)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(p.share * 100)}
          >
            <div className="fill-bar animate-grow h-full rounded-full" style={{ width: `${p.share * 100}%` }} />
          </div>
          <p className="text-xs text-muted-foreground" data-testid="challenge-tasks-done">
            {progressLine(p)}
          </p>
        </div>
      </header>

      <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{c.tasksTitle}</h2>
      <ul className="stagger tint-cycle mb-4 flex flex-col gap-3">
        {p.tasks.map((task) => (
          <TaskItem
            key={task.task.id}
            progress={task}
            lookups={lookups}
            disabled={p.state === 'ended' && !task.done}
            onToggle={(done) => void setManualTaskDone(db, clock, challenge.id, task.task.id, done)}
          />
        ))}
      </ul>
      {hasRules && !earned && <p className="mb-6 text-xs text-muted-foreground">{c.missingData}</p>}

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to={`/challenges/${challenge.id}/edit`}>
            <Pencil aria-hidden />
            {c.edit}
          </Link>
        </Button>
        {!confirming ? (
          <Button variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden />
            {c.delete}
          </Button>
        ) : (
          <div role="alert" className="surface flex w-full flex-col gap-3 p-4">
            <p className="text-sm">{c.deleteConfirm}</p>
            <div className="flex gap-2">
              <Button
                variant="destructive"
                onClick={async () => {
                  await deleteChallenge(db, challenge.id)
                  navigate('/challenges', { replace: true })
                }}
              >
                {c.deleteYes}
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                {c.cancel}
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

function TaskItem({ progress: p, lookups, disabled, onToggle }: { progress: TaskProgress; lookups?: Lookups; disabled: boolean; onToggle: (done: boolean) => void }) {
  const task = p.task
  const title = taskTitle(task)
  if (task.kind === 'manual')
    return (
      <li className="surface p-3" data-testid="challenge-task" data-done={p.done}>
        <button
          type="button"
          role="checkbox"
          aria-checked={p.done}
          aria-label={p.done ? c.markOpen(title) : c.markDone(title)}
          disabled={disabled}
          onClick={() => onToggle(!p.done)}
          className="flex w-full items-center gap-3 text-left disabled:opacity-60"
        >
          <span
            aria-hidden
            className={cn('grid size-7 shrink-0 place-items-center rounded-md border-2 transition-colors', p.done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}
          >
            {p.done && <Check className="animate-pop size-4" strokeWidth={3} />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className={cn('font-medium', p.done && 'text-muted-foreground line-through decoration-2')}>{title}</span>
            <span className="text-xs text-muted-foreground">{p.doneOn ? c.doneOn(dayLabel(p.doneOn)) : c.checklist}</span>
          </span>
        </button>
      </li>
    )
  const chips = ruleChips(task.criteria, lookups)
  // The books that reached the target, at least three; the rest as a count.
  const shown = Math.max(3, p.target)
  return (
    <li className="surface flex flex-col gap-2 p-3" data-testid="challenge-task" data-done={p.done}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="card-title flex items-center gap-1.5 font-semibold">
          {p.done && <Check aria-hidden className="size-4 text-primary" strokeWidth={3} />}
          {title}
        </h3>
        <span className="shrink-0 text-sm font-semibold tabular-nums" data-testid="challenge-task-progress">
          {c.progress(p.value, p.target)}
        </span>
      </div>
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={c.rules}>
          {chips.map((chip) => (
            <li key={chip} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
              {chip}
            </li>
          ))}
        </ul>
      )}
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="fill-bar animate-grow h-full rounded-full" style={{ width: `${(p.value / p.target) * 100}%` }} />
      </div>
      <div className="text-xs text-muted-foreground">
        {p.books.length === 0 ? (
          c.nothingCounted
        ) : (
          <>
            <span className="font-medium">{c.counted}: </span>
            {p.books.slice(0, shown).map((b, i) => (
              <span key={`${b.book.entry.id}-${b.endedOn}`}>
                {i > 0 && ', '}
                <Link to={`/book/${b.book.entry.id}`} className="underline-offset-2 hover:underline">
                  {b.book.title}
                </Link>
              </span>
            ))}
            {p.books.length > shown && c.moreBooks(p.books.length - shown)}
          </>
        )}
      </div>
    </li>
  )
}
