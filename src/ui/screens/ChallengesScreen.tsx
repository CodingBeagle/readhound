import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import type { ChallengeState } from '@/domain/challenges'
import { t } from '@/i18n'
import { BackLink } from '@/ui/books/BackLink'
import { ChallengeCard } from '@/ui/challenges/ChallengeCard'
import { useChallenges } from '@/ui/challenges/useChallenges'
import { Button } from '@/ui/components/ui/button'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'

const c = t.challenges
const SECTIONS: ChallengeState[] = ['active', 'upcoming', 'complete', 'ended']

/** Every reading challenge, grouped: going on, coming up, badges earned and ended (design doc, Reading challenges). */
export function ChallengesScreen() {
  const all = useChallenges()
  if (!all) return null
  return (
    <>
      <BackLink />
      <ScreenHeader title={c.title} />
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{c.intro}</p>
      <Button asChild className="mb-6">
        <Link to="/challenges/new">
          <Plus aria-hidden />
          {c.new}
        </Link>
      </Button>
      {all.length === 0 && (
        <EmptyState>
          <p>{c.empty}</p>
        </EmptyState>
      )}
      {SECTIONS.map((state) => {
        const items = all.filter((p) => p.state === state)
        if (items.length === 0) return null
        return (
          <section key={state} aria-labelledby={`challenges-${state}`} className="mb-6">
            <h2 id={`challenges-${state}`} className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {c.sections[state]}
            </h2>
            <ul className="stagger tint-cycle flex flex-col gap-3">
              {items.map((p) => (
                <li key={p.challenge.id} className="surface">
                  <ChallengeCard progress={p} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
