import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import type { ChallengeProgress } from '@/domain/challenges'
import { cn } from '@/lib/utils'

import { ChallengeBadge } from './ChallengeBadge'
import { progressLine, stateLine } from './describe'


/** One challenge in a list: badge, name, tasks done and a progress bar. Links to its page. */
export function ChallengeCard({ progress: p, compact = false, className }: { progress: ChallengeProgress; compact?: boolean; className?: string }) {
  const { challenge } = p
  const earned = p.state === 'complete'
  return (
    <Link
      to={`/challenges/${challenge.id}`}
      data-testid="challenge-card"
      data-state={p.state}
      className={cn('flex items-center gap-3 transition-transform active:scale-[0.99]', !compact && 'p-3', p.state === 'ended' && 'opacity-75', className)}
    >
      <ChallengeBadge icon={challenge.icon} colour={challenge.colour} earned={earned} share={p.share} size={compact ? 'sm' : 'md'} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('truncate font-semibold', !compact && 'card-title')}>{challenge.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{progressLine(p)}</span>
        </span>
        {!earned && (
          <span
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label={challenge.name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(p.share * 100)}
          >
            <span className="fill-bar animate-grow block h-full rounded-full" style={{ width: `${p.share * 100}%` }} />
          </span>
        )}
        <span className="text-xs text-muted-foreground">{stateLine(p)}</span>
      </span>
      {!compact && <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
    </Link>
  )
}
