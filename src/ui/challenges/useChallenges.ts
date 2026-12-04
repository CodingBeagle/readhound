import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'

import { useServices } from '@/app/services'
import { loadChallengeData } from '@/db/challenges'
import { today as todayOf } from '@/db/clock'
import { allChallengeProgress, type ChallengeProgress } from '@/domain/challenges'
import { useStatsModel } from '@/ui/hooks/useStats'

/** Every challenge with its progress, live as reading is logged. `undefined` while loading. */
export function useChallenges(): ChallengeProgress[] | undefined {
  const { db, clock } = useServices()
  const model = useStatsModel()
  const data = useLiveQuery(() => loadChallengeData(db), [db])
  const today = todayOf(clock)
  return useMemo(() => (model && data ? allChallengeProgress(data.challenges, model, today, { listEntries: data.listEntries }) : undefined), [model, data, today])
}
