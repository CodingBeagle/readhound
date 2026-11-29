import { WEEKLY_STREAK, type AchievementId, type Family, type Special, type Tier } from '@/domain/achievements'
import { t } from '@/i18n'

const a = t.achievements

interface Named {
  achievement: AchievementId
  tier: Tier | 'special'
  /** Weeks in a row, for a weekly streak step. */
  step?: number
}

/** The name an unlock is announced by: the family or special's name, or the weekly streak step. */
export function achievementName({ achievement, tier, step }: Named): string {
  if (achievement === WEEKLY_STREAK) return a.weeklyStreak.step(step ?? 1)
  return tier === 'special' ? a.specials[achievement as Special].name : a.families[achievement as Family].name
}

/** A line saying what was done, for one-off specials and weekly streak steps; undefined for family tiers. */
export function achievementDescription({ achievement, tier, step }: Named): string | undefined {
  if (achievement === WEEKLY_STREAK) return a.weeklyStreak.goal(step ?? 1)
  return tier === 'special' ? a.specials[achievement as Special].description : undefined
}
