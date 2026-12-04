import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useServices } from '@/app/services'
import { WEEKLY_STREAK, type AchievementId, type Tier, type Unlock } from '@/domain/achievements'
import type { ChallengeColour, ChallengeIcon } from '@/domain/challenges'
import { t } from '@/i18n'
import { ChallengeBadge } from '@/ui/challenges/ChallengeBadge'
import { useChallenges } from '@/ui/challenges/useChallenges'
import { ConfettiBurst } from '@/ui/motion/Celebration'

import { Medal } from './Medal'
import { achievementDescription, achievementName } from './names'
import { useAchievementsQuiet } from './quiet'
import { useAchievements } from './useAchievements'

const a = t.achievements

/** Settings key for what has already been celebrated, so each unlock is announced once. */
export const SETTING_ACHIEVEMENTS_SEEN = 'achievementsSeen'
interface Seen {
  ids: string[]
  level: number
}
/** Settings key for the challenges whose completion has been celebrated. */
export const SETTING_CHALLENGES_CELEBRATED = 'challengesCelebrated'

type Toast =
  | { kind: 'unlock'; key: string; achievement: AchievementId; tier: Tier | 'special'; step?: number }
  | { kind: 'level'; key: string; name: string }
  | { kind: 'welcome'; key: string; count: number }
  | { kind: 'batch'; key: string; count: number }
  | { kind: 'challenge'; key: string; id: string; name: string; icon: ChallengeIcon; colour: ChallengeColour }
  | { kind: 'challengeBatch'; key: string; count: number }

const SHOW_MS = 4200
/** More unlocks than this at once (after an import) get one toast together. */
const BATCH_OVER = 3

/**
 * Announces new achievements and level-ups as they happen, one toast at a time
 * with a medal shine and confetti. The first time it runs on a library it
 * marks everything already earned as seen and says hello instead, so an
 * import or demo mode doesn't fire dozens of toasts.
 */
export function AchievementToasts() {
  const { db } = useServices()
  const summary = useAchievements()
  const seen = useLiveQuery(async () => ((await db.settings.get(SETTING_ACHIEVEMENTS_SEEN))?.value as Seen | undefined) ?? null, [db])
  const celebrated = useRef<Set<string> | null>(null)
  const level = useRef(0)
  const [queue, setQueue] = useState<Toast[]>([])
  const [burst, setBurst] = useState(0)
  const navigate = useNavigate()
  const quiet = useAchievementsQuiet()
  const challenges = useChallenges()
  const challengesSeen = useLiveQuery(async () => ((await db.settings.get(SETTING_CHALLENGES_CELEBRATED))?.value as string[] | undefined) ?? null, [db])
  const challengesCelebrated = useRef<Set<string> | null>(null)

  // A challenge completed: one toast each (or one for many after an import). The first run marks what is already complete as seen.
  useEffect(() => {
    if (!challenges || challengesSeen === undefined || quiet) return
    const complete = challenges.filter((p) => p.state === 'complete')
    if (challengesCelebrated.current === null) {
      if (challengesSeen === null) {
        challengesCelebrated.current = new Set(complete.map((p) => p.challenge.id))
        void db.settings.put({ key: SETTING_CHALLENGES_CELEBRATED, value: [...challengesCelebrated.current] })
        return
      }
      challengesCelebrated.current = new Set(challengesSeen)
    }
    const known = challengesCelebrated.current
    const fresh = complete.filter((p) => !known.has(p.challenge.id))
    if (fresh.length === 0) return
    for (const p of fresh) known.add(p.challenge.id)
    void db.settings.put({ key: SETTING_CHALLENGES_CELEBRATED, value: [...known] })
    setQueue((q) => [
      ...q,
      ...(fresh.length > BATCH_OVER
        ? [{ kind: 'challengeBatch', key: `challenges-${fresh[0]!.challenge.id}`, count: fresh.length } satisfies Toast]
        : fresh.map(
            (p): Toast => ({ kind: 'challenge', key: `challenge-${p.challenge.id}`, id: p.challenge.id, name: p.challenge.name, icon: p.challenge.icon, colour: p.challenge.colour }),
          )),
    ])
  }, [challenges, challengesSeen, db, quiet])

  useEffect(() => {
    if (!summary || seen === undefined || quiet) return
    const ids = summary.unlocks.map((u) => u.id)
    if (celebrated.current === null) {
      if (seen === null) {
        celebrated.current = new Set(ids)
        level.current = summary.level.index
        void db.settings.put({ key: SETTING_ACHIEVEMENTS_SEEN, value: { ids, level: summary.level.index } satisfies Seen })
        if (ids.length > 0) setQueue((q) => [...q, { kind: 'welcome', key: 'welcome', count: ids.length }])
        return
      }
      celebrated.current = new Set(seen.ids)
      level.current = seen.level
    }
    const known = celebrated.current
    const fresh = summary.unlocks.filter((u) => !known.has(u.id)).sort(byPoints)
    const levelUp = summary.level.index > level.current
    if (fresh.length === 0 && !levelUp) return
    for (const u of fresh) known.add(u.id)
    level.current = Math.max(level.current, summary.level.index)
    void db.settings.put({ key: SETTING_ACHIEVEMENTS_SEEN, value: { ids: [...known], level: level.current } satisfies Seen })
    setQueue((q) => [
      ...q,
      ...(fresh.length > BATCH_OVER
        ? [{ kind: 'batch', key: `batch-${fresh[0]!.id}`, count: fresh.length } satisfies Toast]
        : fresh.map((u): Toast => ({ kind: 'unlock', key: u.id, achievement: u.achievement, tier: u.tier, step: u.step }))),
      ...(levelUp ? [{ kind: 'level', key: `level-${summary.level.index}`, name: a.levels[summary.level.name] } satisfies Toast] : []),
    ])
  }, [summary, seen, db, quiet])

  const current = queue[0]
  useEffect(() => {
    if (!current) return
    if (current.kind !== 'welcome') setBurst((n) => n + 1)
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS)
    return () => clearTimeout(timer)
  }, [current])

  return (
    <>
      <ConfettiBurst burst={burst} />
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-50 flex justify-center px-4">
        <AnimatePresence mode="wait">
          {current && (
            <motion.button
              key={current.key}
              type="button"
              onClick={() => {
                setQueue((q) => q.slice(1))
                navigate(current.kind === 'challenge' ? `/challenges/${current.id}` : current.kind === 'challengeBatch' ? '/challenges' : '/achievements')
              }}
              className="surface pointer-events-auto flex w-full max-w-sm items-center gap-3 p-3 text-left shadow-xl"
              initial={{ opacity: 0, y: -40, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -24, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            >
              <ToastBody toast={current} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}

function ToastBody({ toast }: { toast: Toast }) {
  if (toast.kind === 'challenge')
    return (
      <>
        <motion.span initial={{ rotate: -30, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.1 }}>
          <ChallengeBadge icon={toast.icon} colour={toast.colour} earned shine />
        </motion.span>
        <span className="flex min-w-0 flex-col">
          <span className="text-xs font-medium text-muted-foreground">{t.challenges.toast}</span>
          <span className="font-semibold">{toast.name}</span>
        </span>
      </>
    )
  if (toast.kind === 'challengeBatch')
    return (
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-muted-foreground">{t.challenges.toast}</span>
        <span className="font-semibold">{t.challenges.toastBatch(toast.count)}</span>
      </span>
    )
  if (toast.kind === 'unlock') {
    const showTier = toast.tier !== 'special' && toast.achievement !== WEEKLY_STREAK
    const name = achievementName(toast)
    const description = achievementDescription(toast)
    return (
      <>
        <motion.span initial={{ rotate: -30, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14, delay: 0.1 }}>
          <Medal achievement={toast.achievement} tier={toast.tier} shine />
        </motion.span>
        <span className="flex min-w-0 flex-col">
          <span className="text-xs font-medium text-muted-foreground">{a.toast}</span>
          <span className="font-semibold">
            {name}
            {showTier && <span className="font-normal text-muted-foreground"> · {a.tiers[toast.tier]}</span>}
          </span>
          {description && <span className="text-xs text-muted-foreground">{description}</span>}
        </span>
      </>
    )
  }
  if (toast.kind === 'level')
    return (
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-muted-foreground">{a.toastLevel}</span>
        <span className="title text-lg">{a.toastLevelBody(toast.name)}</span>
      </span>
    )
  if (toast.kind === 'batch')
    return (
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-muted-foreground">{a.toast}</span>
        <span className="font-semibold">{a.toastBatch(toast.count)}</span>
      </span>
    )
  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-semibold">{a.toastWelcomeTitle}</span>
      <span className="text-sm text-muted-foreground">{a.toastWelcome(toast.count)}</span>
    </span>
  )
}

const byPoints = (x: Unlock, y: Unlock) => y.points - x.points
