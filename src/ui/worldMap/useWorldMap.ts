import { useMemo } from 'react'

import { buildWorldMap, type WorldMap } from '@/domain/worldMap'
import { useStatsModel } from '@/ui/hooks/useStats'

/** The reader's book world map, rebuilt whenever the library changes. */
export function useWorldMap(): WorldMap | undefined {
  const model = useStatsModel()
  return useMemo(() => (model ? buildWorldMap(model) : undefined), [model])
}
