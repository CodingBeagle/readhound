import { animate, useReducedMotion } from 'motion/react'
import { useId, useLayoutEffect, useRef } from 'react'
import { useHref, useNavigate } from 'react-router'

import { shortTitle, type MapPlace, type MapSite, type WorldMap } from '@/domain/worldMap'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { useLook } from '@/ui/season/season'
import { dayLabel } from '@/ui/format'

import { CampArt, Compass, DecorationArt, MapZico, PlaceArt, SiteArt } from './mapArt'

const m = t.screens.worldMap

const SIZE_SCALE: Record<MapPlace['size'], number> = { small: 0.84, medium: 1, large: 1.16 }

type Props = {
  map: WorldMap
  /** Places and building sites are links to their books. Off for previews. */
  interactive?: boolean
  /** Show only this window of the map (a preview), as `[y, height]` in map units. */
  window?: [number, number]
  /** Zico walks the last stretch of road when the map opens. */
  walk?: boolean
  className?: string
}

/**
 * The book world map as one SVG (design doc, Book world map): sea, island,
 * road, places, building sites, scenery, year markers and Zico. Every colour is a theme
 * token, so the map follows the theme and light or dark mode.
 */
export function WorldMapArt({ map, interactive = true, window: view, walk = true, className }: Props) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  // Asleep at night, he stays curled up where he is.
  const asleep = useLook().asleep
  const [top, height] = view ?? [0, map.height]
  const rough = `url(#${id}-rough)`
  const walkPath = walk && !reduce && !asleep && map.road[map.zico.segment] ? map.road[map.zico.segment] : undefined
  // His tent pitched just behind him, off the road.
  const back = map.zico.facing === 'right' ? -1 : 1

  return (
    <svg
      viewBox={`0 ${top} ${map.width} ${height}`}
      className={cn('world-map block w-full', className)}
      role={interactive ? 'group' : undefined}
      aria-label={interactive ? m.mapLabel : undefined}
      aria-hidden={interactive ? undefined : true}
      data-testid={interactive ? 'world-map' : 'world-map-preview'}
    >
      <defs>
        {/* A light wobble makes the lines look drawn by hand. */}
        <filter id={`${id}-rough`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves={2} seed={7} />
          <feDisplacementMap in="SourceGraphic" scale={2.2} />
        </filter>
        <linearGradient id={`${id}-fog`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="var(--map-fog)" stopOpacity={1} />
          <stop offset="1" stopColor="var(--map-fog)" stopOpacity={0} />
        </linearGradient>
        <pattern id={`${id}-waves`} width={36} height={22} patternUnits="userSpaceOnUse">
          <path d="M4 8q4-4 8 0t8 0M20 19q4-4 8 0t8 0" stroke="var(--map-wave)" strokeWidth={0.9} fill="none" strokeLinecap="round" />
        </pattern>
      </defs>

      <rect y={0} width={map.width} height={map.height} fill="var(--map-sea)" />
      <rect y={0} width={map.width} height={map.height} fill={`url(#${id}-waves)`} />
      <path d={map.coast} fill="var(--map-land-edge)" transform="translate(0 3)" filter={rough} />
      <path d={map.coast} fill="var(--map-land)" stroke="var(--map-ink)" strokeWidth={1.2} filter={rough} />

      <g filter={rough}>
        {map.decorations.map((d, i) => (
          <g key={i} transform={`translate(${d.x} ${d.y})${d.flip ? ' scale(-1 1)' : ''}`} opacity={0.9}>
            <DecorationArt kind={d.kind} />
          </g>
        ))}
        {map.road.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="var(--map-road)" strokeWidth={5} strokeLinecap="round" />
        ))}
        {map.road.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="var(--map-ink)" strokeWidth={0.9} strokeDasharray="3 4" strokeLinecap="round" opacity={0.55} />
        ))}
        <path d={map.trail} fill="none" stroke="var(--map-ink)" strokeWidth={1.1} strokeDasharray="0.5 4" strokeLinecap="round" opacity={0.6} />
      </g>

      {/* The start: a signpost where the road begins. */}
      <g transform={`translate(${map.start.x} ${map.start.y})`} filter={rough}>
        <path d="M0 2v-20" stroke="var(--map-ink)" strokeWidth={1.4} />
        <path d="M-2 -18h17l4 4-4 4h-17z" fill="var(--map-wall)" stroke="var(--map-ink)" strokeWidth={1.1} strokeLinejoin="round" />
      </g>
      <text x={map.start.x + 8} y={map.start.y - 11} textAnchor="middle" className="map-label" fontSize={6}>
        {m.start}
      </text>

      {/* Where the next finished book will go. */}
      <text x={map.next.x} y={map.next.y} textAnchor="middle" className="map-label map-next" fontSize={14}>
        ?
      </text>

      {map.years.map((y) => (
        <g key={y.year} transform={`translate(${y.x} ${y.y})`} data-testid="map-year">
          <rect x={-14} y={-7} width={28} height={12} rx={2} fill="var(--map-wall)" stroke="var(--map-ink)" strokeWidth={0.9} />
          <text y={2} textAnchor="middle" className="map-label" fontSize={7}>
            {y.year}
          </text>
        </g>
      ))}

      {map.places.map((place) => (
        <Stop key={place.entryId} stop={place} interactive={interactive} rough={rough} label={m.placeLabel(place.title, m.kinds[place.kind].name, dayLabel(place.firstFinishedOn))}>
          <g transform={`scale(${SIZE_SCALE[place.size]})`}>
            <PlaceArt kind={place.kind} />
          </g>
          {place.visits > 1 && (
            <g transform="translate(18 -40)" data-testid="map-reread">
              <path d="M0 0v14" stroke="var(--map-ink)" strokeWidth={1} />
              <path d="M0 0h10l-3 3.5 3 3.5h-10z" fill="var(--map-star)" stroke="var(--map-ink)" strokeWidth={0.7} />
              <text x={4.5} y={5.6} textAnchor="middle" fontSize={5.5} fontWeight={800} fill="var(--map-ink)">
                {place.visits}
              </text>
            </g>
          )}
          {place.favourite && (
            <path
              data-testid="map-favourite"
              transform="translate(-20 -44)"
              d="M0 -5l1.5 3.2 3.4.4-2.5 2.3.7 3.4-3.1-1.7-3.1 1.7.7-3.4-2.5-2.3 3.4-.4z"
              fill="var(--map-star)"
              stroke="var(--map-ink)"
              strokeWidth={0.6}
            />
          )}
        </Stop>
      ))}

      {map.sites.map((site, i) => (
        <Stop key={site.entryId} stop={site} interactive={interactive} rough={rough} label={m.siteLabel(site.title, m.kinds[site.kind].name, Math.round(site.progress * 100))}>
          <g transform={`scale(${SIZE_SCALE[site.size] * 0.92})`} data-testid="map-site" data-progress={site.progress}>
            <SiteArt kind={site.kind} progress={site.progress} clipId={`${id}-site-${i}`} />
          </g>
        </Stop>
      ))}

      <g transform={`translate(${map.zico.x + back * 16} ${map.zico.y - 2}) scale(0.85)`} filter={rough} data-testid="map-camp">
        <CampArt />
      </g>
      <WalkingZico map={map} path={walkPath} />

      {/* Unread lands: fog over the top of the map, with a compass in it. */}
      <rect y={0} width={map.width} height={96} fill={`url(#${id}-fog)`} pointerEvents="none" />
      <text x={map.width / 2} y={34} textAnchor="middle" className="map-label map-fog-label" fontSize={11}>
        {m.unexplored}
      </text>
      <g transform={`translate(${map.width - 34} 38)`}>
        <Compass label={m.north} />
      </g>
    </svg>
  )
}

/**
 * Zico at his spot. Given the road segment that leads there, he first walks
 * it (legs moving), then stops. He is drawn at the end from the first render,
 * so without animation he is simply there.
 */
function WalkingZico({ map, path }: { map: WorldMap; path?: string }) {
  const look = useLook()
  const group = useRef<SVGGElement>(null)
  const road = useRef<SVGPathElement>(null)
  const end = `translate(${map.zico.x} ${map.zico.y})`
  // Before the first paint, so he never shows at the end and then jumps back.
  useLayoutEffect(() => {
    const g = group.current
    const p = road.current
    if (!path || !g || !p || typeof p.getTotalLength !== 'function') return
    const length = p.getTotalLength()
    const moveTo = (v: number) => {
      const at = p.getPointAtLength(v * length)
      g.setAttribute('transform', `translate(${at.x} ${at.y})`)
    }
    moveTo(0)
    g.classList.add('map-zico-walking')
    const controls = animate(0, 1, {
      duration: 1.8,
      delay: 0.3,
      ease: [0.4, 0, 0.3, 1],
      onUpdate: moveTo,
      onComplete: () => g.classList.remove('map-zico-walking'),
    })
    return () => {
      controls.stop()
      g.classList.remove('map-zico-walking')
      g.setAttribute('transform', end)
    }
  }, [path, end])
  return (
    <>
      {path && <path ref={road} d={path} fill="none" stroke="none" />}
      <g ref={group} transform={end}>
        <g transform={map.zico.facing === 'left' ? 'scale(-1.15 1.15)' : 'scale(1.15)'}>
          <MapZico look={look} />
        </g>
      </g>
    </>
  )
}

function Stop({
  stop,
  interactive,
  rough,
  label,
  children,
}: {
  stop: MapPlace | MapSite
  interactive: boolean
  rough: string
  label: string
  children: React.ReactNode
}) {
  const to = `/book/${stop.entryId}`
  const href = useHref(to)
  const navigate = useNavigate()
  const body = (
    <>
      <ellipse className="map-focus" cx={0} cy={-18} rx={30} ry={30} fill="none" stroke="var(--ring)" strokeWidth={2} />
      <g filter={rough}>{children}</g>
      <text y={13} textAnchor="middle" className="map-label" fontSize={8}>
        {shortTitle(stop.title)}
      </text>
    </>
  )
  if (!interactive)
    return (
      <g transform={`translate(${stop.x} ${stop.y})`} className="map-stop">
        {body}
      </g>
    )
  return (
    <a
      href={href}
      aria-label={label}
      className="map-stop"
      data-entry={stop.entryId}
      onClick={(e) => {
        e.preventDefault()
        navigate(to)
      }}
    >
      {/* The link fills its place, so a tap anywhere on it opens the book. */}
      <g transform={`translate(${stop.x} ${stop.y})`}>
        <rect x={-30} y={-56} width={60} height={74} fill="transparent" />
        {body}
      </g>
    </a>
  )
}
