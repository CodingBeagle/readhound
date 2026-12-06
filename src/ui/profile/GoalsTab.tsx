import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'

import { useServices } from '@/app/services'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { Field, Input } from '@/ui/components/ui/input'
import { LevelCard } from '@/ui/achievements/LevelCard'
import { ChallengeBadgesSummary } from '@/ui/challenges/HomeChallenges'
import { useAchievements } from '@/ui/achievements/useAchievements'
import { Section } from '@/ui/layout/Section'
import { useSetWeeklyGoal, useWeeklyGoal } from '@/ui/hooks/useWeeklyGoal'
import { Status } from '@/ui/profile/Status'

const p = t.screens.profile

/** Profile > Goals: achievements, challenge badges, the yearly goal and the weekly pages goal. */
export function GoalsTab() {
  return (
    <>
      <AchievementsSection />
      <Section title={t.challenges.title}>
        <ChallengeBadgesSummary />
      </Section>
      <GoalSection />
      <WeeklyGoalSection />
    </>
  )
}

function AchievementsSection() {
  const summary = useAchievements()
  if (!summary) return null
  return (
    <Section title={t.achievements.title}>
      <LevelCard summary={summary} />
    </Section>
  )
}

// ---------- Goal ----------

const toNumber = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Math.round(Number(v))))

function GoalSection() {
  const { db, clock } = useServices()
  const year = clock.now().getFullYear()
  const goal = useLiveQuery(async () => (await db.goals.get(year)) ?? null, [db, year])
  // Lives here so it survives the form re-mounting after a save.
  const [message, setMessage] = useState<string>()
  if (goal === undefined) return null
  // Re-mount the form when the stored goal changes (e.g. after an import).
  return <GoalForm key={JSON.stringify(goal)} year={year} books={goal?.targetBooks} pages={goal?.targetPages} message={message} setMessage={setMessage} />
}

function GoalForm({
  year,
  books,
  pages,
  message,
  setMessage,
}: {
  year: number
  books?: number
  pages?: number
  message?: string
  setMessage: (m: string) => void
}) {
  const { collections } = useServices()
  const [form, setForm] = useState({ books: books?.toString() ?? '', pages: pages?.toString() ?? '' })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    await collections.setGoal({ year, targetBooks: toNumber(form.books) || undefined, targetPages: toNumber(form.pages) || undefined })
    setMessage(p.goal.saved)
  }

  return (
    <Section title={p.goal.title(year)}>
      <form onSubmit={save} className="flex flex-col gap-2">
        <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Field label={p.goal.books}>
            <Input inputMode="numeric" value={form.books} onChange={(e) => setForm({ ...form, books: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Field label={p.goal.pages}>
            <Input inputMode="numeric" value={form.pages} onChange={(e) => setForm({ ...form, pages: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Button type="submit">{t.common.save}</Button>
        </div>
        <Status>{message ?? p.goal.hint}</Status>
      </form>
    </Section>
  )
}

// ---------- Weekly goal ----------

function WeeklyGoalSection() {
  const target = useWeeklyGoal()
  const [message, setMessage] = useState<string>()
  if (target === undefined) return null
  return <WeeklyGoalForm key={target ?? 'none'} target={target ?? undefined} message={message} setMessage={setMessage} />
}

function WeeklyGoalForm({ target, message, setMessage }: { target?: number; message?: string; setMessage: (m: string) => void }) {
  const setGoal = useSetWeeklyGoal()
  const [value, setValue] = useState(target?.toString() ?? '')
  const w = p.weeklyGoal

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const n = toNumber(value) || undefined
    await setGoal(n)
    setMessage(n ? w.saved : w.removed)
  }

  return (
    <Section title={w.title}>
      <form onSubmit={save} className="flex flex-col gap-2">
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label={w.pages}>
            <Input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Button type="submit">{t.common.save}</Button>
        </div>
        <Status>{message ?? w.hint}</Status>
      </form>
    </Section>
  )
}
