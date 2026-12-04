import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import type { ChallengeProgress } from '@/domain/challenges'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'

import { ChallengeBadge } from './ChallengeBadge'
import { ChallengeCard } from './ChallengeCard'
import { useChallenges } from './useChallenges'

const c = t.challenges
const SHOWN = 3

/** Challenges going on now, on Home. Hidden when there are none. */
export function HomeChallenges({ className }: { className?: string }) {
  const all = useChallenges()
  const active = all?.filter((p) => p.state === 'active') ?? []
  if (active.length === 0) return null
  return (
    <section aria-labelledby="home-challenges" className={cn('animate-rise surface flex flex-col gap-3 p-4', className)} data-testid="home-challenges">
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-challenges" className="card-title font-semibold">
          {c.homeTitle}
        </h2>
        <Link to="/challenges" className="flex items-center gap-0.5 text-sm font-medium">
          {active.length > SHOWN ? c.homeMore(active.length - SHOWN) : c.open}
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {active.slice(0, SHOWN).map((p) => (
          <li key={p.challenge.id}>
            <ChallengeCard progress={p} compact />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Challenge summary with a link, for Profile › Goals and the Achievements screen. */
export function ChallengeBadgesSummary() {
  const all = useChallenges()
  if (!all) return null
  const active = all.filter((p) => p.state === 'active').length
  const badges = all.filter((p) => p.state === 'complete')
  return (
    <Link to="/challenges" className="surface flex flex-col gap-3 p-4 transition-transform active:scale-[0.99]" data-testid="challenge-summary">
      <span className="text-sm text-muted-foreground">{all.length === 0 ? c.intro : c.profileSummary(active, badges.length)}</span>
      <span className="flex items-center gap-1.5">
        {badges.length === 0 ? (
          <span className="text-xs text-muted-foreground">{c.badgesNone}</span>
        ) : (
          badges.slice(0, 6).map((p) => <BadgeFor key={p.challenge.id} progress={p} />)
        )}
        <span className="ml-auto flex items-center gap-0.5 text-sm font-medium">
          {all.length === 0 ? c.new : c.open}
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </span>
    </Link>
  )
}

function BadgeFor({ progress: p }: { progress: ChallengeProgress }) {
  return (
    <span title={p.challenge.name}>
      <ChallengeBadge icon={p.challenge.icon} colour={p.challenge.colour} earned size="sm" className="animate-pop" />
      <span className="sr-only">{c.badgeLabel(p.challenge.name, true)}</span>
    </span>
  )
}
