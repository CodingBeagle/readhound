import { PLACE_KINDS, placeCounts } from '@/domain/worldMap'
import { t } from '@/i18n'
import { BackLink } from '@/ui/books/BackLink'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { useLook } from '@/ui/season/season'
import { PlaceIcon, SiteArt } from '@/ui/worldMap/mapArt'
import { useWorldMap } from '@/ui/worldMap/useWorldMap'
import { WorldMapArt } from '@/ui/worldMap/WorldMapArt'

const m = t.screens.worldMap

/**
 * The book world map (design doc, Book world map): every finished book is a
 * place on the road, Zico camps at its end, and books being read are building
 * sites next to him.
 * Tap a place to open its book.
 */
export function WorldMapScreen() {
  const map = useWorldMap()
  const look = useLook()
  if (!map) return null
  const blank = map.places.length + map.sites.length === 0
  const counts = new Map(placeCounts(map).map((c) => [c.kind, c.count]))
  const passed = map.places.at(-1)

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
            {look.asleep ? m.asleep : map.sites.length > 0 ? m.zicoAt.sites(map.sites.map((s) => s.title)) : passed ? m.zicoAt.place(passed.title) : m.zicoAt.start}
          </p>
          <div className="mx-auto mb-5 max-w-xl overflow-hidden surface">
            <WorldMapArt map={map} />
          </div>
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
              <li className="flex items-center gap-3">
                <svg viewBox="-32 -66 64 72" className="size-11 shrink-0" aria-hidden>
                  <SiteArt kind="tower" progress={0.5} clipId="legend-site" />
                </svg>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{m.site.name}</span>
                  <span className="block text-xs text-muted-foreground">{m.site.genres}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{map.sites.length}</span>
              </li>
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">{m.rereads}</p>
            <p className="mt-1 text-xs text-muted-foreground">{m.unknownGenre}</p>
          </section>
        </>
      )}
    </>
  )
}
