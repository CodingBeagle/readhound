import { ChevronRight, Map as MapIcon } from 'lucide-react'
import { Link } from 'react-router'

import { t } from '@/i18n'
import { cn } from '@/lib/utils'

import { useWorldMap } from './useWorldMap'
import { WorldMapArt } from './WorldMapArt'

const m = t.screens.worldMap
/** How much of the map the preview shows, in map units, around Zico. */
const PREVIEW_HEIGHT = 170

/** Home card with a peek at the book world map around Zico; opens the map. Hidden while the map is blank. */
export function WorldMapCard({ className }: { className?: string }) {
  const map = useWorldMap()
  if (!map || (map.places.length === 0 && !map.journey.entryId)) return null
  const top = Math.max(0, Math.min(map.height - PREVIEW_HEIGHT, map.zico.y - PREVIEW_HEIGHT * 0.45))

  return (
    <section aria-label={m.homeLabel} data-testid="world-map-card" className={cn('animate-rise surface overflow-hidden', className)}>
      <Link to="/map" className="block focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <span className="flex items-center justify-between gap-2 p-4 pb-2 text-sm font-semibold text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <MapIcon aria-hidden className="size-4" />
            {m.homeLabel}
          </span>
          <span className="flex items-center gap-1 text-xs font-medium">
            {m.places(map.places.length)}
            <ChevronRight aria-hidden className="size-4" />
          </span>
        </span>
        <WorldMapArt map={map} interactive={false} walk={false} window={[top, PREVIEW_HEIGHT]} />
      </Link>
    </section>
  )
}
