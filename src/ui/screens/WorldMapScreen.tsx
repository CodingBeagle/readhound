import { useState } from 'react'

import { PLACE_KINDS, placeCounts, type WorldMap } from '@/domain/worldMap'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BackLink } from '@/ui/books/BackLink'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { useLook } from '@/ui/season/season'
import { EventMarker, PlaceIcon } from '@/ui/worldMap/mapArt'
import { useWorldMap } from '@/ui/worldMap/useWorldMap'
import { WorldMapArt } from '@/ui/worldMap/WorldMapArt'

const m = t.screens.worldMap

/** What Zico is up to, in one line. */
function statusLine(map: WorldMap): string {
  const { journey, checkpoint } = map
  const at = checkpoint.title ?? m.status.homeVillage
  if (journey.state === 'travelling' && journey.title) return m.status.travelling(Math.round(journey.progress * 100), journey.title)
  if (journey.title) return m.status.waiting(at, journey.title)
  return m.status.camping(at)
}

/**
 * The book world map (design doc, Book world map): every finished book is a
 * place on the road from Zico's home village. As the reader reads, Zico
 * travels into the fog of war towards the next place, which appears when the
 * book is finished, and things happen to him on the way.
 * Tap a place to open its book, or an event marker to read what happened.
 */
export function WorldMapScreen() {
  const map = useWorldMap()
  const look = useLook()
  const [picked, setPicked] = useState<number>()
  if (!map) return null
  const blank = map.places.length === 0 && !map.journey.entryId
  const counts = new Map(placeCounts(map).map((c) => [c.kind, c.count]))
  const events = map.journey.events
  // The latest event is shown until the reader picks another.
  const selected = picked !== undefined && picked < events.length ? picked : events.length - 1

  return (
    <>
      <BackLink />
      <ScreenHeader title={m.title} />
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{m.intro}</p>
      {blank ? (
        <EmptyState>{m.empty}</EmptyState>
      ) : (
        <>
          <p className="mb-3 text-sm font-medium" data-testid="world-map-status">
            {look.asleep ? m.asleep : statusLine(map)}
          </p>
          <div className="mx-auto mb-5 max-w-xl overflow-hidden surface">
            <WorldMapArt map={map} selectedEvent={selected >= 0 ? selected : undefined} onSelectEvent={setPicked} />
          </div>
          <section aria-labelledby="map-adventures" className="mx-auto mb-5 max-w-xl surface p-4" data-testid="map-adventures">
            <h2 id="map-adventures" className="card-title mb-3 text-sm font-semibold">
              {m.adventures}
            </h2>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.noAdventures}</p>
            ) : (
              <ol className="map-tokens flex flex-col gap-2">
                {[...events.keys()].reverse().map((i) => {
                  const event = events[i]!
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => setPicked(i)}
                        aria-pressed={i === selected}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-lg p-2 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          i === selected && 'bg-muted',
                        )}
                      >
                        <svg viewBox="-10 -10 20 20" className="mt-0.5 size-6 shrink-0" aria-hidden>
                          <EventMarker kind={event.kind} selected={false} />
                        </svg>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-medium text-muted-foreground">{m.eventKinds[event.kind]}</span>
                          {(event.kind === 'travel' ? m.events.travel : m.events.camp)[event.story]}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
          <section aria-labelledby="map-legend" className="mx-auto mb-5 max-w-xl surface p-4">
            <h2 id="map-legend" className="card-title mb-3 text-sm font-semibold">
              {m.legend}
            </h2>
            <ul className="map-tokens grid gap-3 sm:grid-cols-2">
              {PLACE_KINDS.map((kind) => (
                <li key={kind} className="flex items-center gap-3" data-testid={`legend-${kind}`}>
                  <PlaceIcon kind={kind} className="size-11 shrink-0" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{m.kinds[kind].name}</span>
                    <span className="block text-xs text-muted-foreground">{m.kinds[kind].genres}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{counts.get(kind) ?? 0}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">{m.hidden}</p>
            <p className="mt-1 text-xs text-muted-foreground">{m.rereads}</p>
            <p className="mt-1 text-xs text-muted-foreground">{m.unknownGenre}</p>
          </section>
        </>
      )}
    </>
  )
}
