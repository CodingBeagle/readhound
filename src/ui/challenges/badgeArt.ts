import {
  BookOpen,
  Coffee,
  Compass,
  Feather,
  Flame,
  Flower2,
  Globe,
  Heart,
  Landmark,
  Languages,
  Leaf,
  Library,
  Moon,
  Mountain,
  Snowflake,
  Star,
  Sun,
  Trophy,
  type LucideIcon,
} from 'lucide-react'

import type { ChallengeColour, ChallengeIcon } from '@/domain/challenges'

export const CHALLENGE_ICON_ART: Record<ChallengeIcon, LucideIcon> = {
  trophy: Trophy,
  book: BookOpen,
  globe: Globe,
  mountain: Mountain,
  feather: Feather,
  landmark: Landmark,
  languages: Languages,
  compass: Compass,
  snowflake: Snowflake,
  sun: Sun,
  leaf: Leaf,
  flower: Flower2,
  heart: Heart,
  star: Star,
  flame: Flame,
  coffee: Coffee,
  moon: Moon,
  library: Library,
}

/** Light, mid and dark stop of each badge colour. Fixed colours, like the medals, so badges look the same in every theme. */
export const CHALLENGE_PAINT: Record<ChallengeColour, [string, string, string]> = {
  gold: ['#fff3b0', '#f2b705', '#b77a0b'],
  rose: ['#ffe4ec', '#f43f5e', '#9f1239'],
  violet: ['#ede9fe', '#8b5cf6', '#5b21b6'],
  sky: ['#e0f2fe', '#38bdf8', '#0369a1'],
  teal: ['#ccfbf1', '#14b8a6', '#0f766e'],
  lime: ['#ecfccb', '#84cc16', '#3f6212'],
  orange: ['#ffedd5', '#f97316', '#c2410c'],
  slate: ['#f1f5f9', '#94a3b8', '#475569'],
}
