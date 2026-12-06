import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2, X } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useServices } from '@/app/services'
import { createChallenge, updateChallenge } from '@/db/challenges'
import { today as todayOf } from '@/db/clock'
import {
  CHALLENGE_COLOURS,
  CHALLENGE_ICONS,
  CRITERIA_KEYS,
  checkChallenge,
  criteriaKeys,
  defaultCriterion,
  DISTINCT_BY,
  normaliseChallenge,
  TEMPLATE_IDS,
  windowFor,
  windowKindOf,
  WINDOW_KINDS,
  withoutCriterion,
  type BooksTask,
  type Challenge,
  type ChallengeCriteria,
  type ChallengeDraft,
  type ChallengeProblem,
  type ChallengeTask,
  type CriterionKey,
  type DistinctBy,
  type TaskDraft,
  type TemplateId,
  type WindowKind,
} from '@/domain/challenges'
import type { EditionFormat } from '@/domain/types'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BackLink } from '@/ui/books/BackLink'
import { ChallengeBadge } from '@/ui/challenges/ChallengeBadge'
import { CHALLENGE_ICON_ART, CHALLENGE_PAINT } from '@/ui/challenges/badgeArt'
import { useLookups, type Lookups } from '@/ui/challenges/describe'
import { countryName, languageName } from '@/ui/format'
import { templateChallenge } from '@/ui/challenges/templates'
import { ChipToggle } from '@/ui/components/ChipToggle'
import { Button } from '@/ui/components/ui/button'
import { Field, Input, Select, Textarea } from '@/ui/components/ui/input'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'

const c = t.challenges
const FORMATS: EditionFormat[] = ['hardcover', 'paperback', 'ebook', 'audiobook', 'other']
const COMMON_LANGUAGES = ['dan', 'eng', 'swe', 'nor', 'ger', 'fre', 'spa', 'ita']
const COMMON_COUNTRIES = ['DK', 'SE', 'NO', 'GB', 'US', 'DE', 'FR', 'JP']

/** A task in the editor: `rules` keeps rows shown even while a rule is still empty. */
type EditTask = TaskDraft & { key: string; rules: CriterionKey[] }

interface Form {
  name: string
  description: string
  icon: Challenge['icon']
  colour: Challenge['colour']
  window: WindowKind
  from: string
  to: string
  tasks: EditTask[]
  template?: string
}

let keySeq = 0
const nextKey = () => `task-${++keySeq}`

function toForm(draft: ChallengeDraft & { tasks: (TaskDraft | ChallengeTask)[] }, today: string): Form {
  return {
    name: draft.name,
    description: draft.description ?? '',
    icon: draft.icon,
    colour: draft.colour,
    window: windowKindOf(draft, today),
    from: draft.from ?? '',
    to: draft.to ?? '',
    tasks: draft.tasks.map((task) => ({ ...task, key: nextKey(), rules: task.kind === 'books' ? criteriaKeys(task.criteria) : [] })),
    template: draft.template,
  }
}

const blank = (today: string): Form => ({
  name: '',
  description: '',
  icon: 'trophy',
  colour: 'gold',
  window: 'year',
  ...(windowFor('year', today) as { from: string; to: string }),
  tasks: [{ kind: 'books', count: 1, criteria: {}, key: nextKey(), rules: [] }],
})

/** The problem with a form, including rule rows that have nothing picked yet. */
function formProblem(form: Form): ChallengeProblem | undefined {
  for (const task of form.tasks) if (task.kind === 'books' && task.rules.some((r) => !criteriaKeys(task.criteria).includes(r))) return 'emptyRule'
  return checkChallenge({ name: form.name, from: form.from || undefined, to: form.to || undefined, tasks: form.tasks.map(toTask) as ChallengeTask[] })
}

function toTask(task: EditTask): TaskDraft {
  if (task.kind === 'manual') return { id: task.id, kind: 'manual', label: task.label.trim(), doneOn: task.doneOn }
  return { id: task.id, kind: 'books', count: task.count, distinct: task.distinct, label: task.label?.trim() || undefined, criteria: task.criteria }
}

/** Create a challenge (blank or from a ready-made one, `?template=`) or edit one (`/challenges/:id/edit`). */
export function ChallengeEditScreen() {
  const { challengeId } = useParams()
  const [params] = useSearchParams()
  const { db, clock } = useServices()
  const today = todayOf(clock)
  const existing = useLiveQuery(async () => (challengeId ? ((await db.challenges.get(challengeId)) ?? null) : null), [db, challengeId])
  const lookups = useLookups()
  if (existing === undefined || !lookups) return null
  if (challengeId && !existing)
    return (
      <>
        <BackLink />
        <EmptyState>
          <p>{c.notFound}</p>
        </EmptyState>
      </>
    )
  const template = params.get('template')
  const initial = existing
    ? toForm(normaliseChallenge(existing), today)
    : template && (TEMPLATE_IDS as readonly string[]).includes(template)
      ? toForm(templateChallenge(template as TemplateId, today), today)
      : blank(today)
  return <Editor key={existing?.id ?? template ?? 'blank'} initial={initial} existingId={existing?.id} lookups={lookups} today={today} />
}

function Editor({ initial, existingId, lookups, today }: { initial: Form; existingId?: string; lookups: Lookups; today: string }) {
  const { db, clock } = useServices()
  const navigate = useNavigate()
  const [form, setForm] = useState(initial)
  const [showProblem, setShowProblem] = useState(false)
  const [saving, setSaving] = useState(false)
  const problem = formProblem(form)
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  const setTask = (key: string, patch: (task: EditTask) => EditTask) => setForm((f) => ({ ...f, tasks: f.tasks.map((task) => (task.key === key ? patch(task) : task)) }))
  const move = (index: number, by: number) =>
    setForm((f) => {
      const tasks = [...f.tasks]
      const [task] = tasks.splice(index, 1)
      tasks.splice(index + by, 0, task!)
      return { ...f, tasks }
    })

  const chooseWindow = (kind: WindowKind) => {
    if (kind === 'custom') return set({ window: kind })
    const w = windowFor(kind, today)
    set({ window: kind, from: w.from ?? '', to: w.to ?? '' })
  }

  const save = async () => {
    if (problem) return setShowProblem(true)
    setSaving(true)
    const draft: ChallengeDraft = {
      name: form.name,
      description: form.description,
      icon: form.icon,
      colour: form.colour,
      from: form.from || undefined,
      to: form.to || undefined,
      tasks: form.tasks.map(toTask),
      template: form.template,
    }
    if (existingId) {
      await updateChallenge(db, clock, existingId, draft)
      navigate(`/challenges/${existingId}`, { replace: true })
    } else {
      const id = await createChallenge(db, clock, draft)
      navigate(`/challenges/${id}`, { replace: true })
    }
  }

  return (
    <>
      <BackLink />
      <ScreenHeader title={existingId ? c.editTitle : c.createTitle} />
      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        noValidate
      >
        <div className="flex items-center gap-4">
          <ChallengeBadge icon={form.icon} colour={form.colour} earned size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <Field label={c.name}>
              <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} required aria-invalid={showProblem && problem === 'name'} />
            </Field>
          </div>
        </div>
        <Field label={c.description}>
          <Textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={300} className="min-h-16" />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{c.icon}</legend>
          <div role="radiogroup" aria-label={c.icon} className="flex flex-wrap gap-1.5">
            {CHALLENGE_ICONS.map((icon) => {
              const Icon = CHALLENGE_ICON_ART[icon]
              return (
                <button
                  key={icon}
                  type="button"
                  role="radio"
                  aria-checked={form.icon === icon}
                  aria-label={c.iconNames[icon]}
                  onClick={() => set({ icon })}
                  className={cn('grid size-10 place-items-center rounded-full border transition-colors', form.icon === icon ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}
                >
                  <Icon aria-hidden className="size-5" />
                </button>
              )
            })}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{c.colour}</legend>
          <div role="radiogroup" aria-label={c.colour} className="flex flex-wrap gap-2">
            {CHALLENGE_COLOURS.map((colour) => (
              <button
                key={colour}
                type="button"
                role="radio"
                aria-checked={form.colour === colour}
                aria-label={c.colourNames[colour]}
                onClick={() => set({ colour })}
                className={cn('size-9 rounded-full ring-offset-2 ring-offset-background transition-shadow', form.colour === colour && 'ring-2 ring-foreground')}
                style={{ background: `linear-gradient(140deg, ${CHALLENGE_PAINT[colour][0]}, ${CHALLENGE_PAINT[colour][1]} 50%, ${CHALLENGE_PAINT[colour][2]})` }}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium">{c.when}</legend>
          <div role="group" aria-label={c.when} className="flex flex-wrap gap-2">
            {WINDOW_KINDS.map((kind) => (
              <ChipToggle key={kind} pressed={form.window === kind} onClick={() => chooseWindow(kind)}>
                {c.windows[kind]}
              </ChipToggle>
            ))}
          </div>
          {form.window === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={c.from}>
                <Input type="date" value={form.from} onChange={(e) => set({ from: e.target.value })} />
              </Field>
              <Field label={c.to}>
                <Input type="date" value={form.to} onChange={(e) => set({ to: e.target.value })} aria-invalid={showProblem && problem === 'dates'} />
              </Field>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{c.windowHint}</p>
        </fieldset>

        <section aria-labelledby="tasks-title" className="flex flex-col gap-3">
          <div>
            <h2 id="tasks-title" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {c.tasksTitle}
            </h2>
            <p className="text-xs text-muted-foreground">{c.tasksHint}</p>
          </div>
          <ol className="flex flex-col gap-3">
            {form.tasks.map((task, index) => (
              <li key={task.key} className="surface flex flex-col gap-3 p-3" data-testid="edit-task">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {index + 1}. {task.kind === 'books' ? c.booksTask : c.manualTask}
                  </span>
                  <span className="flex gap-0.5">
                    <Button type="button" size="icon" variant="ghost" aria-label={c.moveUp} disabled={index === 0} onClick={() => move(index, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={c.moveDown} disabled={index === form.tasks.length - 1} onClick={() => move(index, 1)}>
                      <ArrowDown />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={c.removeTask} onClick={() => set({ tasks: form.tasks.filter((x) => x.key !== task.key) })}>
                      <Trash2 />
                    </Button>
                  </span>
                </div>
                {task.kind === 'manual' ? (
                  <Field label={c.manualLabel}>
                    <Input
                      value={task.label}
                      placeholder={c.manualPlaceholder}
                      maxLength={120}
                      onChange={(e) => setTask(task.key, (x) => ({ ...x, label: e.target.value }) as EditTask)}
                      aria-invalid={showProblem && problem === 'taskLabel' && !task.label.trim()}
                    />
                  </Field>
                ) : (
                  <BooksTaskEditor task={task} lookups={lookups} today={today} onChange={(patch) => setTask(task.key, patch)} invalidCount={showProblem && problem === 'count'} />
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => set({ tasks: [...form.tasks, { kind: 'books', count: 1, criteria: {}, key: nextKey(), rules: [] }] })}>
              <Plus aria-hidden />
              {c.addBooksTask}
            </Button>
            <Button type="button" variant="outline" onClick={() => set({ tasks: [...form.tasks, { kind: 'manual', label: '', key: nextKey(), rules: [] }] })}>
              <ListChecks aria-hidden />
              {c.addManualTask}
            </Button>
          </div>
        </section>

        {showProblem && problem && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {c.problems[problem]}
          </p>
        )}
        <Button type="submit" size="lg" disabled={saving}>
          {existingId ? c.save : c.create}
        </Button>
      </form>
    </>
  )
}

function BooksTaskEditor({
  task,
  lookups,
  today,
  onChange,
  invalidCount,
}: {
  task: Extract<EditTask, { kind: 'books' }>
  lookups: Lookups
  today: string
  onChange: (patch: (task: EditTask) => EditTask) => void
  invalidCount: boolean
}) {
  const update = (patch: Partial<BooksTask>) => onChange((x) => ({ ...x, ...patch }) as EditTask)
  const setCriteria = (criteria: ChallengeCriteria) => update({ criteria })
  const unused = CRITERIA_KEYS.filter((k) => !task.rules.includes(k))
  return (
    <>
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Field label={c.count}>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={Number.isNaN(task.count) ? '' : task.count}
            onChange={(e) => update({ count: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
            aria-invalid={invalidCount}
          />
        </Field>
        <Field label={c.distinct}>
          <Select value={task.distinct ?? 'book'} onChange={(e) => update({ distinct: e.target.value === 'book' ? undefined : (e.target.value as DistinctBy) })}>
            {DISTINCT_BY.map((d) => (
              <option key={d} value={d}>
                {c.distinctOptions[d]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={c.taskLabel}>
        <Input value={task.label ?? ''} maxLength={120} onChange={(e) => update({ label: e.target.value })} />
      </Field>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{c.rules}</span>
        {task.rules.length === 0 && <p className="text-xs text-muted-foreground">{c.noRules}</p>}
        {task.rules.map((rule) => (
          <div key={rule} className="flex flex-col gap-2 rounded-md border bg-card/50 p-2.5" data-testid="edit-rule">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{c.criteria[rule]}</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`${c.removeRule}: ${c.criteria[rule]}`}
                onClick={() => onChange((x) => ({ ...x, rules: x.rules.filter((r) => r !== rule), criteria: withoutCriterion((x as BooksTask).criteria, rule) }) as EditTask)}
              >
                <X />
              </Button>
            </div>
            <RuleEditor rule={rule} criteria={task.criteria} lookups={lookups} onChange={setCriteria} />
          </div>
        ))}
        {unused.length > 0 && (
          <Select
            aria-label={c.addRule}
            value=""
            onChange={(e) => {
              const rule = e.target.value as CriterionKey
              if (!rule) return
              onChange((x) => ({ ...x, rules: [...x.rules, rule], criteria: { ...(x as BooksTask).criteria, ...defaultCriterion(rule, today) } }) as EditTask)
            }}
          >
            <option value="">{`+ ${c.addRule}`}</option>
            {unused.map((k) => (
              <option key={k} value={k}>
                {c.criteria[k]}
              </option>
            ))}
          </Select>
        )}
      </div>
    </>
  )
}

const toggle = <T,>(list: readonly T[] | undefined, value: T): T[] => (list?.includes(value) ? list.filter((x) => x !== value) : [...(list ?? []), value])
const numberOrUndefined = (value: string) => (value === '' ? undefined : Math.max(0, Math.round(Number(value))))

function RuleEditor({ rule, criteria: r, lookups, onChange }: { rule: CriterionKey; criteria: ChallengeCriteria; lookups: Lookups; onChange: (criteria: ChallengeCriteria) => void }) {
  const chips = <T extends string>(options: readonly T[], selected: readonly T[] | undefined, label: (value: T) => string, set: (next: T[]) => void) => (
    <div role="group" aria-label={c.criteria[rule]} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <ChipToggle key={o} pressed={!!selected?.includes(o)} onClick={() => set(toggle(selected, o))}>
          {label(o)}
        </ChipToggle>
      ))}
    </div>
  )
  switch (rule) {
    case 'genres':
      return lookups.genres.length === 0 ? (
        <p className="text-xs text-muted-foreground">{c.noGenres}</p>
      ) : (
        chips(
          lookups.genres.map((g) => g.id),
          r.genres,
          (id) => lookups.genres.find((g) => g.id === id)?.name ?? id,
          (genres) => onChange({ ...r, genres }),
        )
      )
    case 'fiction':
      return (
        <div role="group" aria-label={c.criteria.fiction} className="flex flex-wrap gap-1.5">
          <ChipToggle pressed={r.fiction === true} onClick={() => onChange({ ...r, fiction: true })}>
            {c.fiction}
          </ChipToggle>
          <ChipToggle pressed={r.fiction === false} onClick={() => onChange({ ...r, fiction: false })}>
            {c.nonFiction}
          </ChipToggle>
        </div>
      )
    case 'languages': {
      const options = [...new Set([...COMMON_LANGUAGES, ...lookups.languages, ...(r.languages ?? [])])]
      return chips(options, r.languages, languageName, (languages) => onChange({ ...r, languages }))
    }
    case 'countries': {
      const options = [...new Set([...COMMON_COUNTRIES, ...lookups.countries, ...(r.countries ?? [])])]
      return chips(options, r.countries, countryName, (countries) => onChange({ ...r, countries }))
    }
    case 'authors':
      return lookups.authors.length === 0 ? (
        <p className="text-xs text-muted-foreground">{c.noAuthors}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {chips(
            r.authors ?? [],
            r.authors,
            (id) => lookups.authors.find((a) => a.id === id)?.name ?? id,
            (authors) => onChange({ ...r, authors }),
          )}
          <Select
            aria-label={c.criteria.authors}
            value=""
            onChange={(e) => e.target.value && onChange({ ...r, authors: [...(r.authors ?? []), e.target.value] })}
          >
            <option value="">{`+ ${c.criteria.authors}`}</option>
            {lookups.authors
              .filter((a) => !r.authors?.includes(a.id))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </Select>
        </div>
      )
    case 'translated':
    case 'owned':
      return null
    case 'pages':
      return (
        <div className="grid grid-cols-2 gap-3">
          <Field label={c.minPages}>
            <Input type="number" inputMode="numeric" min={0} value={r.minPages ?? ''} onChange={(e) => onChange({ ...r, minPages: numberOrUndefined(e.target.value) })} />
          </Field>
          <Field label={c.maxPages}>
            <Input type="number" inputMode="numeric" min={0} value={r.maxPages ?? ''} onChange={(e) => onChange({ ...r, maxPages: numberOrUndefined(e.target.value) })} />
          </Field>
        </div>
      )
    case 'published':
      return (
        <div className="grid grid-cols-2 gap-3">
          <Field label={c.publishedFrom}>
            <Input type="number" inputMode="numeric" value={r.publishedFrom ?? ''} onChange={(e) => onChange({ ...r, publishedFrom: numberOrUndefined(e.target.value) })} />
          </Field>
          <Field label={c.publishedTo}>
            <Input type="number" inputMode="numeric" value={r.publishedTo ?? ''} onChange={(e) => onChange({ ...r, publishedTo: numberOrUndefined(e.target.value) })} />
          </Field>
        </div>
      )
    case 'formats':
      return chips(FORMATS, r.formats, (f) => t.formats[f], (formats) => onChange({ ...r, formats }))
    case 'listId':
      return lookups.lists.length === 0 ? (
        <p className="text-xs text-muted-foreground">{c.noLists}</p>
      ) : (
        <Select aria-label={c.criteria.listId} value={r.listId ?? ''} onChange={(e) => onChange({ ...r, listId: e.target.value })}>
          <option value="">{c.pickList}</option>
          {lookups.lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Select>
      )
    case 'reread':
      return (
        <div role="group" aria-label={c.criteria.reread} className="flex flex-wrap gap-1.5">
          <ChipToggle pressed={r.reread === true} onClick={() => onChange({ ...r, reread: true })}>
            {c.rereadOnly}
          </ChipToggle>
          <ChipToggle pressed={r.reread === false} onClick={() => onChange({ ...r, reread: false })}>
            {c.firstReadOnly}
          </ChipToggle>
        </div>
      )
  }
}
