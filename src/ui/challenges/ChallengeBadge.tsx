import { Trophy } from 'lucide-react'

import type { ChallengeColour, ChallengeIcon } from '@/domain/challenges'
import { cn } from '@/lib/utils'

import { CHALLENGE_ICON_ART, CHALLENGE_PAINT } from './badgeArt'

const SIZES = {
  sm: { box: 'size-9', icon: 'size-4', tail: 'h-3 w-2', ring: 3 },
  md: { box: 'size-12', icon: 'size-5', tail: 'h-4 w-2.5', ring: 4 },
  lg: { box: 'size-20', icon: 'size-9', tail: 'h-6 w-4', ring: 5 },
}

/**
 * A challenge's badge: a rosette in the challenge's colour with two ribbon
 * tails once earned. Before that it is a muted disc with a ring that fills
 * with the challenge's progress.
 */
export function ChallengeBadge({
  icon,
  colour,
  earned,
  share = 0,
  size = 'md',
  shine = false,
  className,
}: {
  icon: ChallengeIcon
  colour: ChallengeColour
  earned: boolean
  /** Progress 0–1, drawn as a ring while not earned. */
  share?: number
  size?: keyof typeof SIZES
  shine?: boolean
  className?: string
}) {
  const Icon = CHALLENGE_ICON_ART[icon] ?? Trophy
  const [light, mid, dark] = CHALLENGE_PAINT[colour] ?? CHALLENGE_PAINT.gold
  const s = SIZES[size]
  if (!earned) {
    const pct = Math.round(Math.min(1, Math.max(0, share)) * 100)
    return (
      <span
        aria-hidden
        data-earned="false"
        className={cn('relative grid shrink-0 place-items-center rounded-full', s.box, className)}
        style={{ background: `conic-gradient(${mid} ${pct}%, var(--muted) ${pct}% 100%)` }}
      >
        <span className="grid place-items-center rounded-full bg-card text-muted-foreground" style={{ position: 'absolute', inset: s.ring }}>
          <Icon className={s.icon} strokeWidth={2.25} />
        </span>
      </span>
    )
  }
  return (
    <span aria-hidden data-earned="true" className={cn('relative inline-grid shrink-0 place-items-center', s.box, className)}>
      {/* Ribbon tails behind the rosette. */}
      <span className={cn('absolute -bottom-1 left-[22%] origin-top rotate-[18deg] rounded-b-sm', s.tail)} style={{ background: dark, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)' }} />
      <span className={cn('absolute right-[22%] -bottom-1 origin-top -rotate-[18deg] rounded-b-sm', s.tail)} style={{ background: dark, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)' }} />
      <span
        className={cn('medal relative grid size-full place-items-center rounded-full', shine && 'medal-shine')}
        style={{
          background: `linear-gradient(140deg, ${light}, ${mid} 50%, ${dark})`,
          boxShadow: `inset 0 0 0 3px rgb(255 255 255 / 35%), 0 4px 14px -4px ${dark}`,
          color: '#1f160b',
        }}
      >
        <Icon className={cn(s.icon, 'relative drop-shadow-sm')} strokeWidth={2.25} />
      </span>
    </span>
  )
}
