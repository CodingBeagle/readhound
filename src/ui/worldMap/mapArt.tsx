/**
 * Original line art for the book world map (design doc, Book world map).
 *
 * Every piece is drawn around its foot at (0, 0), about 50 units wide, in
 * theme tokens: ink outlines (`--map-ink`), pale walls (`--map-wall`) and one
 * colour from the theme's chart palette per kind of place, so the map belongs
 * to every theme.
 */
import type { DecorationKind, PlaceKind } from '@/domain/worldMap'
import type { Look } from '@/domain/wardrobe'
import { houndColors as c } from '@/ui/brand/houndArt'

/** The colour each kind of place is painted in. */
const KIND_COLOUR: Readonly<Record<PlaceKind, string>> = {
  castle: 'var(--chart-1)',
  tower: 'var(--chart-2)',
  city: 'var(--chart-3)',
  harbour: 'var(--chart-4)',
  village: 'var(--chart-5)',
  temple: 'var(--chart-2)',
  forest: 'var(--chart-3)',
}

const ink = { stroke: 'var(--map-ink)', strokeWidth: 1.3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
const wall = { ...ink, fill: 'var(--map-wall)' }
const dark = { fill: 'var(--map-ink)' }

function Shadow({ rx = 22 }: { rx?: number }) {
  return <ellipse cx={0} cy={0.5} rx={rx} ry={3.2} fill="var(--map-ink)" opacity={0.12} />
}

function Castle({ colour }: { colour: string }) {
  const roof = { ...ink, fill: colour }
  return (
    <>
      <Shadow rx={26} />
      <path d="M-17 0v-16h4v-3h3v3h4v-3h3v3h6v-3h3v3h4v-3h3v3h4V0z" {...wall} />
      <rect x={-25} y={-30} width={11} height={30} {...wall} />
      <rect x={14} y={-30} width={11} height={30} {...wall} />
      <path d="M-27 -30l7.5-15 7.5 15z" {...roof} />
      <path d="M12 -30l7.5-15 7.5 15z" {...roof} />
      <rect x={-7} y={-38} width={14} height={22} {...wall} />
      <path d="M-9 -38l9-15 9 15z" {...roof} />
      <path d="M0 -53v-7" {...ink} />
      <path d="M0 -60l7 2.5-7 2.5z" fill={colour} stroke="var(--map-ink)" strokeWidth={0.8} />
      <path d="M-4.5 0v-7a4.5 4.5 0 0 1 9 0v7z" {...dark} />
      <rect x={-21} y={-24} width={3} height={5} rx={1.5} {...dark} />
      <rect x={18} y={-24} width={3} height={5} rx={1.5} {...dark} />
      <rect x={-1.5} y={-32} width={3} height={5} rx={1.5} {...dark} />
    </>
  )
}

function Tower({ colour }: { colour: string }) {
  return (
    <>
      <Shadow rx={20} />
      <rect x={6} y={-12} width={15} height={12} {...wall} />
      <path d="M4 -12l9.5-8 9.5 8z" {...ink} fill={colour} />
      <path d="M-9 0l2-40h14l2 40z" {...wall} />
      <path d="M-11 -40h22v-3h-22z" {...ink} fill="var(--map-wall)" />
      <path d="M-11 -43l11-19 11 19z" {...ink} fill={colour} />
      <path d="M0 -62v-3" {...ink} />
      <path d="M0 -71l1.4 3 3.2.4-2.3 2.2.6 3.2-2.9-1.6-2.9 1.6.6-3.2-2.3-2.2 3.2-.4z" fill="var(--map-star)" stroke="var(--map-ink)" strokeWidth={0.6} />
      <circle cx={0} cy={-30} r={2.4} {...dark} />
      <rect x={-1.6} y={-20} width={3.2} height={5} rx={1.6} {...dark} />
      <path d="M-3 0v-6a3 3 0 0 1 6 0v6z" {...dark} />
      <rect x={11} y={-8} width={3} height={4} {...dark} />
    </>
  )
}

function City({ colour }: { colour: string }) {
  const roof = { ...ink, fill: colour }
  return (
    <>
      <Shadow rx={27} />
      <rect x={-25} y={-14} width={12} height={14} {...wall} />
      <path d="M-27 -14l8-8 8 8z" {...roof} />
      <rect x={13} y={-17} width={13} height={17} {...wall} />
      <path d="M11 -17l8.5-8 8.5 8z" {...roof} />
      <rect x={-13} y={-24} width={12} height={24} {...wall} />
      <path d="M-15 -24l8-9 8 9z" {...roof} />
      <rect x={0} y={-36} width={10} height={36} {...wall} />
      <path d="M-1 -36l6-18 6 18z" {...roof} />
      <circle cx={5} cy={-29} r={2} fill="var(--map-wall)" {...ink} strokeWidth={0.8} />
      {[
        [-21, -9],
        [-17, -9],
        [-10, -18],
        [-5, -18],
        [-10, -11],
        [-5, -11],
        [3, -20],
        [3, -12],
        [16, -11],
        [21, -11],
      ].map(([x, y]) => (
        <rect key={`${x}:${y}`} x={x} y={y} width={2} height={3} {...dark} />
      ))}
      <path d="M5 0v-5" stroke="var(--map-ink)" strokeWidth={2.6} />
    </>
  )
}

function Harbour({ colour }: { colour: string }) {
  return (
    <>
      <path d="M-6 1c5-6 30-6 32 0c-2 5-27 6-32 0z" fill="var(--map-sea)" stroke="var(--map-wave)" strokeWidth={1} />
      <path d="M2 -1h3M10 2h4" stroke="var(--map-wave)" strokeWidth={0.9} strokeLinecap="round" />
      <Shadow rx={12} />
      <path d="M-20 0l2-30h8l2 30z" {...wall} />
      <path d="M-19.3 -10h10.6l.3 5h-11.2zM-18.6 -21h9.2l.3 5h-9.8z" fill={colour} />
      <path d="M-20 0l2-30h8l2 30z" {...ink} fill="none" />
      <rect x={-17.5} y={-36} width={7} height={6} {...ink} fill="var(--map-star)" />
      <path d="M-19 -36l5-5 5 5z" {...ink} fill={colour} />
      <path d="M-22 -34l-5-2M-6 -34l5-2" stroke="var(--map-star)" strokeWidth={1.2} strokeLinecap="round" />
      <path d="M-8 -2h14" stroke="var(--map-ink)" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M-4 -2v4M3 -2v4" {...ink} />
      <path d="M10 -2h14l-3 4h-8z" {...ink} fill="var(--map-wall)" />
      <path d="M17 -2v-20" {...ink} />
      <path d="M17.5 -21c6 4 7 11 5 17h-5z" {...ink} fill={colour} />
    </>
  )
}

function Village({ colour }: { colour: string }) {
  const roof = { ...ink, fill: colour }
  return (
    <>
      <Shadow rx={26} />
      <rect x={-24} y={-11} width={14} height={11} {...wall} />
      <path d="M-26.5 -11c2-5 5-9 9.5-11c4.5 2 7.5 6 9.5 11z" {...roof} />
      <path d="M-19 0v-5h4v5z" {...dark} />
      <rect x={-6} y={-15} width={17} height={15} {...wall} />
      <rect x={4} y={-25} width={3.5} height={7} {...ink} fill="var(--map-wall)" />
      <path d="M-8.5 -15c2.5-6 6-10 11-12c5 2 8.5 6 11 12z" {...roof} />
      <path d="M5.5 -27c-2-2 2-3 0-5c-2-2 2-3 0-5" stroke="var(--map-ink)" strokeWidth={0.9} fill="none" opacity={0.5} strokeLinecap="round" />
      <rect x={-2.5} y={-9} width={3} height={3} {...dark} />
      <path d="M4 0v-6h4v6z" {...dark} />
      <path d="M20 0v-6" {...ink} />
      <circle cx={20} cy={-11} r={6} {...ink} fill="var(--map-tree)" />
    </>
  )
}

function Temple({ colour }: { colour: string }) {
  return (
    <>
      <Shadow rx={25} />
      <rect x={-23} y={-4} width={46} height={4} {...wall} />
      <rect x={-20} y={-7} width={40} height={3} {...wall} />
      {[-16, -8, 0, 8, 16].map((x) => (
        <rect key={x} x={x - 1.6} y={-25} width={3.2} height={18} {...wall} />
      ))}
      <rect x={-21} y={-28.5} width={42} height={3.5} {...wall} />
      <path d="M-23 -28.5l23-12 23 12z" {...ink} fill={colour} />
      <circle cx={0} cy={-33} r={2} {...ink} fill="var(--map-wall)" strokeWidth={0.8} />
    </>
  )
}

function Pine({ x = 0, y = 0, s = 1 }: { x?: number; y?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0v-4" {...ink} />
      <path d="M0 -24l7 11h-3l5 9h-18l5-9h-3z" {...ink} fill="var(--map-tree)" />
    </g>
  )
}

function Round({ x = 0, y = 0, s = 1 }: { x?: number; y?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0v-6" {...ink} />
      <circle cx={0} cy={-12} r={7} {...ink} fill="var(--map-tree)" />
    </g>
  )
}

function Forest({ colour }: { colour: string }) {
  return (
    <>
      <Shadow rx={26} />
      <Pine x={-15} y={-6} s={1.15} />
      <Pine x={14} y={-7} s={1.25} />
      <Round x={-2} y={-9} s={1.05} />
      <rect x={-8} y={-9} width={13} height={9} {...wall} />
      <path d="M-10 -9l8.5-7 8.5 7z" {...ink} fill={colour} />
      <path d="M-3.5 0v-5h3v5z" {...dark} />
      <Pine x={-23} y={0} s={0.85} />
      <Round x={22} y={1} s={0.8} />
      <Pine x={7} y={2} s={0.6} />
    </>
  )
}

const PLACE_ART: Record<PlaceKind, (p: { colour: string }) => React.ReactNode> = {
  castle: Castle,
  tower: Tower,
  city: City,
  harbour: Harbour,
  village: Village,
  temple: Temple,
  forest: Forest,
}

/** One place, standing on (0, 0). */
export function PlaceArt({ kind }: { kind: PlaceKind }) {
  const Art = PLACE_ART[kind]
  return <Art colour={KIND_COLOUR[kind]} />
}

/** A small icon of a kind of place, for the legend. */
export function PlaceIcon({ kind, className }: { kind: PlaceKind; className?: string }) {
  return (
    <svg viewBox="-32 -66 64 72" className={className} aria-hidden>
      <PlaceArt kind={kind} />
    </svg>
  )
}

/** How tall the art of each kind stands, so a site can show the share of it that is built. */
const KIND_HEIGHT: Record<PlaceKind, number> = { castle: 60, tower: 72, city: 55, harbour: 42, village: 28, temple: 41, forest: 31 }

/**
 * A building site for a book being read: the place it will become, built up
 * to the share of the book read (the rest a faint outline), in scaffolding.
 */
export function SiteArt({ kind, progress, clipId }: { kind: PlaceKind; progress: number; clipId: string }) {
  const height = KIND_HEIGHT[kind]
  // Always at least the foundations, and never quite finished while still being read.
  const built = height * Math.min(0.92, Math.max(0.1, progress))
  const top = -built
  const wood = { stroke: 'var(--map-scaffold)', strokeWidth: 1.6, strokeLinecap: 'round' as const, fill: 'none' }
  const planks = Array.from({ length: Math.floor(built / 11) }, (_, i) => -(i + 1) * 11)
  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <rect x={-40} y={top} width={80} height={built + 6} />
        </clipPath>
      </defs>
      <g opacity={0.28} strokeDasharray="2 2">
        <PlaceArt kind={kind} />
      </g>
      <g clipPath={`url(#${clipId})`}>
        <PlaceArt kind={kind} />
      </g>
      <g {...wood}>
        <path d={`M-25 1V${top - 6}M25 1V${top - 6}`} />
        {planks.map((y) => (
          <path key={y} d={`M-27 ${y}H27`} />
        ))}
        <path d={`M-25 ${top - 2}L25 1`} strokeWidth={1} opacity={0.7} />
      </g>
      {/* A crane hoisting the next stones. */}
      <g {...wood} strokeWidth={1.2}>
        <path d={`M25 ${top - 6}V${top - 16}H8`} />
        <path d={`M10 ${top - 16}v6`} strokeWidth={0.7} stroke="var(--map-ink)" />
      </g>
      <rect x={7} y={top - 10} width={6} height={4} fill="var(--map-wall)" stroke="var(--map-ink)" strokeWidth={0.7} />
    </>
  )
}

/** A camp for a book being read: a tent, a flag and a small fire. */
export function CampArt() {
  return (
    <>
      <Shadow rx={20} />
      <path d="M-18 0l11-22 11 22z" {...ink} fill="var(--map-camp)" />
      <path d="M-7 -22l3 22h-6z" fill="var(--map-ink)" opacity={0.75} />
      <path d="M-7 -22v-10" {...ink} />
      <path d="M-7 -32l8 3-8 3z" fill="var(--map-star)" stroke="var(--map-ink)" strokeWidth={0.8} />
      <path d="M8 1l8-3M8 -2l8 3" stroke="var(--map-ink)" strokeWidth={1.6} strokeLinecap="round" />
      <g className="animate-flicker">
        <path d="M12 -2c-4-3-2-7 0-10c1 3 4 4 3 7c0 2-1 3-3 3z" fill="#f59e0b" />
        <path d="M12 -2c-2-1.5-1-3.5 0-5c.6 1.5 2 2 1.4 3.5c0 1-.5 1.5-1.4 1.5z" fill="#fde047" />
      </g>
    </>
  )
}

/** Scenery between places. */
export function DecorationArt({ kind }: { kind: DecorationKind }) {
  switch (kind) {
    case 'trees':
      return (
        <>
          <Round x={-5} y={0} s={0.75} />
          <Round x={5} y={2} s={0.9} />
        </>
      )
    case 'pine':
      return (
        <>
          <Pine x={-5} y={1} s={0.7} />
          <Pine x={4} y={0} s={0.85} />
        </>
      )
    case 'hill':
      return (
        <>
          <path d="M-16 0c5-12 11-14 16-14s10 6 16 14" {...ink} fill="var(--map-land-edge)" />
          <path d="M-6 -6c2-2 4-3 6-3" {...ink} strokeWidth={0.9} fill="none" />
        </>
      )
    case 'grass':
      return <path d="M-8 0l-1-5M-6 0l1-6M-4 0l2-4M4 0l-1-5M6 0l1-6M8 0l2-4" {...ink} strokeWidth={0.9} />
    case 'rocks':
      return (
        <>
          <path d="M-9 0c0-5 3-7 6-7s5 3 5 7z" {...ink} fill="var(--map-wall)" />
          <path d="M1 0c0-3 2-4 4-4s3 2 3 4z" {...ink} fill="var(--map-wall)" />
        </>
      )
    case 'flowers':
      return (
        <>
          <path d="M-6 0v-4M0 0v-6M6 0v-4" {...ink} strokeWidth={0.8} />
          <circle cx={-6} cy={-5} r={1.8} fill="var(--chart-5)" />
          <circle cx={0} cy={-7} r={1.8} fill="var(--chart-4)" />
          <circle cx={6} cy={-5} r={1.8} fill="var(--chart-1)" />
        </>
      )
  }
}

/** A compass rose for the corner of the map. */
export function Compass({ label }: { label: string }) {
  return (
    <g aria-hidden>
      <circle r={15} fill="none" {...ink} strokeWidth={0.9} />
      <circle r={11} fill="none" {...ink} strokeWidth={0.5} strokeDasharray="1.5 2" />
      <path d="M0 -18l3.5 15h-7z" fill="var(--map-ink)" />
      <path d="M0 18l3.5-15h-7z" fill="var(--map-wall)" {...ink} strokeWidth={0.8} />
      <path d="M-18 0l15-3v6zM18 0l-15-3v6z" fill="var(--map-wall)" {...ink} strokeWidth={0.8} />
      <text y={-21} textAnchor="middle" fontSize={8} fontWeight={700} fill="var(--map-ink)">
        {label}
      </text>
    </g>
  )
}

/** Zico seen from the side, standing on (0, 0) and facing right. Lies down to sleep at night. */
export function MapZico({ look }: { look: Pick<Look, 'asleep' | 'hat'> }) {
  if (look.asleep)
    return (
      <g data-testid="map-zico" data-asleep="true">
        <ellipse cx={0} cy={0.5} rx={13} ry={2.6} fill="var(--map-ink)" opacity={0.15} />
        <path d="M-11 -2c-3 0-5-3-3-5" stroke={c.fur} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        <ellipse cx={-2} cy={-4.5} rx={10} ry={5} fill={c.fur} />
        <path d="M-9 -7c3-3 9-4 13-1c-4 1-9 2-13 1z" fill={c.ear} />
        <ellipse cx={-2} cy={-1.5} rx={7} ry={2} fill={c.cream} />
        <circle cx={9} cy={-4} r={4.6} fill={c.fur} />
        <ellipse cx={12.5} cy={-2.6} rx={3} ry={2.2} fill={c.cream} />
        <circle cx={15.2} cy={-3.2} r={1} fill={c.ink} />
        <path d="M8.5 -5.5q1.5 1 3 0" stroke={c.ink} strokeWidth={0.8} fill="none" strokeLinecap="round" />
        <path d="M7 -7c-2 1-3 4-1 6c1-2 2-4 1-6z" fill={c.ear} />
        <g className="map-zzz" fill="var(--map-ink)" fontWeight={800}>
          <text x={13} y={-11} fontSize={6}>
            z
          </text>
          <text x={18} y={-17} fontSize={8}>
            z
          </text>
        </g>
      </g>
    )
  return (
    <g data-testid="map-zico">
      <ellipse cx={0} cy={0.5} rx={11} ry={2.4} fill="var(--map-ink)" opacity={0.15} />
      <path className="map-zico-tail" d="M-9 -13c-3-2-4-6-3-10" stroke={c.fur} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <circle cx={-12} cy={-23.5} r={1.4} fill={c.cream} />
      <g className="map-zico-legs" stroke={c.cream} strokeWidth={2.4} strokeLinecap="round">
        <path className="map-leg-a" d="M-7 -9v8.5" />
        <path className="map-leg-b" d="M-4 -9v8.5" />
        <path className="map-leg-b" d="M4 -9v8.5" />
        <path className="map-leg-a" d="M7 -9v8.5" />
      </g>
      <ellipse cx={0} cy={-12} rx={10.5} ry={5.5} fill={c.fur} />
      <path d="M-8 -15c4-3 11-3 14 0c-4 1.5-10 1.5-14 0z" fill={c.ear} />
      <ellipse cx={0} cy={-9} rx={7} ry={2.2} fill={c.cream} />
      <circle cx={10} cy={-20} r={5.4} fill={c.fur} />
      <path d="M9.6 -25.2l1 10" stroke={c.cream} strokeWidth={1.6} strokeLinecap="round" />
      <ellipse cx={14} cy={-17.8} rx={3.6} ry={2.6} fill={c.cream} />
      <circle cx={17.3} cy={-18.8} r={1.2} fill={c.ink} />
      <circle cx={11.8} cy={-21.6} r={1} fill={c.ink} />
      <path d="M7.5 -23c-2.5 1-3.5 6-1.5 9c1.5-1.5 2.5-5 1.5-9z" fill={c.ear} />
      {look.hat === 'santa' && (
        <g data-testid="map-zico-santa">
          <path d="M5 -24.5c1-4 5-6 10-4l-1 3.5z" fill="#dc2626" />
          <path d="M15 -28.5c2 0 3 2 2.5 4" stroke="#dc2626" strokeWidth={1.6} fill="none" strokeLinecap="round" />
          <circle cx={17.5} cy={-24} r={1.4} fill="#fff" />
          <path d="M4.5 -24.5l10.5 -1.2" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
        </g>
      )}
    </g>
  )
}
