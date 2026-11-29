import { useId } from 'react'

import type { GlassesItem, Look, LookHat, LookOutfit } from '@/domain/wardrobe'

import { houndShapes as s } from './houndArt'
import { Nightcap, PyjamaSleeves } from './Pyjamas'
import { SantaHat } from './SantaHat'

/**
 * Zico's wardrobe items (design doc, Wardrobe), in the same flat style as the
 * rest of his artwork and with fixed colours, so he looks the same in every theme.
 * Hats are drawn around the same origin as `SantaHat` (the middle of the brim,
 * about 210 units wide), so every hat goes on with the same transforms.
 */
// oxlint-disable-next-line react/only-export-components
export const WARDROBE_COLORS = {
  wizard: { base: '#6d28d9', shade: '#4c1d95', band: '#f59e0b', star: '#fde047' },
  beret: { base: '#0f766e', shade: '#115e59', shine: '#2dd4bf' },
  reading: { frame: '#7c3f16', glass: '#e0f2fe' },
  shades: { frame: '#111827', lens: '#1f2937', shine: '#ffffff' },
  jumper: { base: '#e0a526', shade: '#b7801a', knit: '#fbe3a6', cuff: '#9a6a12' },
  bowtie: { base: '#db2777', shade: '#9d174d', dot: '#fff7ed' },
} as const

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}z`

/** A squat wizard hat with a crooked tip, a gold band and stars: for the fantasy reader. */
export function WizardHat({ transform }: { transform: string }) {
  const w = WARDROBE_COLORS.wizard
  return (
    <g className="wizard-hat" transform={transform} data-testid="hat-wizard">
      <path d="M-74 -14C-58 -66 -28 -112 14 -134c26-12 60-12 84 6c-26-2-46 6-56 26c-10 22 0 54 28 88z" fill={w.base} />
      <path d="M-74 -14C-58 -66 -28 -112 14 -134c-26 30-42 70-46 120z" fill={w.shade} opacity="0.55" />
      <path d={star(-16, -78, 16)} fill={w.star} />
      <path d={star(30, -46, 11)} fill={w.star} />
      <path d={star(98, -128, 13)} fill={w.star} />
      <ellipse cx="0" cy="-4" rx="122" ry="24" fill={w.shade} />
      <ellipse cx="0" cy="-10" rx="118" ry="20" fill={w.base} />
      <path d="M-74 -26c40 12 108 12 148 0l2 16c-40 12-112 12-152 0z" fill={w.band} />
    </g>
  )
}

/** A soft beret, tipped jauntily to one side, with a little stalk on top: for the poet. */
export function Beret({ transform }: { transform: string }) {
  const b = WARDROBE_COLORS.beret
  return (
    <g className="beret" transform={transform} data-testid="hat-beret">
      <path d="M2 -98c-3-10 2-18 10-20" stroke={b.shade} strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M-100 -12c-18-40 18-84 96-88c82-4 136 28 130 66c-4 22-34 30-70 30h-140c-8 0-14-2-16-8z" fill={b.base} />
      <path d="M-100 -12c-12-28 4-58 42-74c-22 22-30 50-24 82z" fill={b.shade} opacity="0.6" />
      <path d="M-20 -88c34-6 74 0 98 14c-30-4-66-6-98-4z" fill={b.shine} opacity="0.45" />
      <rect x="-100" y="-20" width="200" height="22" rx="11" fill={b.shade} />
    </g>
  )
}

/** Whichever hat the look calls for, placed with `transform`. */
export function Hat({ hat, transform }: { hat: LookHat | null; transform: string }) {
  if (hat === 'santa') return <SantaHat transform={transform} />
  if (hat === 'nightcap') return <Nightcap transform={transform} />
  if (hat === 'wizard') return <WizardHat transform={transform} />
  if (hat === 'beret') return <Beret transform={transform} />
  return null
}

/** Glasses for the front-facing artwork (logo and Home buddy), drawn over the eyes. */
export function GlassesFront({ glasses }: { glasses: GlassesItem | null }) {
  if (glasses === 'reading') {
    const g = WARDROBE_COLORS.reading
    return (
      <g className="glasses" data-testid="glasses-reading" stroke={g.frame} strokeWidth={8} strokeLinecap="round" fill="none">
        {s.eyes.map((e) => (
          <circle key={e.cx} cx={e.cx} cy={e.cy} r={30} fill={g.glass} fillOpacity={0.22} />
        ))}
        <path d="M248 216q8-9 16 0" />
        <path d="M188 216l-10-8M324 216l10-8" />
      </g>
    )
  }
  if (glasses === 'shades') {
    const g = WARDROBE_COLORS.shades
    return (
      <g className="glasses" data-testid="glasses-shades">
        {s.eyes.map((e) => (
          <g key={e.cx}>
            <path d={`M${e.cx - 36} ${e.cy - 20}h72c0 26-12 44-36 44s-36-18-36-44z`} fill={g.lens} stroke={g.frame} strokeWidth={6} strokeLinejoin="round" />
            <path d={`M${e.cx - 22} ${e.cy - 12}l18 0-22 22z`} fill={g.shine} opacity={0.4} />
          </g>
        ))}
        <path d="M178 202h156" stroke={g.frame} strokeWidth={10} strokeLinecap="round" />
      </g>
    )
  }
  return null
}

/**
 * Outfits for the front-facing artwork. Sleeves (pyjamas, jumper) rest on the
 * book under the paws; the bow tie sits under his chin. Drawn after the book
 * and before the paws.
 */
export function OutfitFront({ outfit, festive }: { outfit: LookOutfit | null; festive: boolean }) {
  if (outfit === 'pyjamas') return <PyjamaSleeves festive={festive} />
  if (outfit === 'jumper') {
    const j = WARDROBE_COLORS.jumper
    return (
      <g className="jumper" data-testid="outfit-jumper">
        {/* A ribbed roll neck peeking out under his chin. */}
        <path d="M196 326c36 14 84 14 120 0l4 28c-40 14-88 14-128 0z" fill={j.base} />
        <path d="M206 334v18M222 338v18M238 340v18M254 341v18M270 340v18M286 338v18M302 334v18" stroke={j.shade} strokeWidth={4} strokeLinecap="round" />
        {s.paws.map((p) => (
          <g key={p.cx}>
            <rect x={p.cx - 38} y={p.cy - 48} width={76} height={50} rx={24} fill={j.base} />
            {/* A cable knit down the middle of each sleeve. */}
            <path d={`M${p.cx - 8} ${p.cy - 44}l8 8-8 8 8 8-8 8M${p.cx + 8} ${p.cy - 44}l-8 8 8 8-8 8 8 8`} stroke={j.knit} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <rect x={p.cx - 39} y={p.cy - 22} width={78} height={20} rx={10} fill={j.cuff} />
            <path d={`M${p.cx - 24} ${p.cy - 18}v12M${p.cx - 8} ${p.cy - 18}v12M${p.cx + 8} ${p.cy - 18}v12M${p.cx + 24} ${p.cy - 18}v12`} stroke={j.shade} strokeWidth={4} strokeLinecap="round" />
          </g>
        ))}
      </g>
    )
  }
  if (outfit === 'bowtie') {
    const b = WARDROBE_COLORS.bowtie
    return (
      <g className="bowtie" data-testid="outfit-bowtie">
        <path d="M252 344L198 316c-10 18-10 40 0 58z" fill={b.base} />
        <path d="M260 344l54-28c10 18 10 40 0 58z" fill={b.base} />
        <path d="M198 316c-6 10-8 22-6 32l60-4z" fill={b.shade} opacity="0.5" />
        <path d="M314 316c6 10 8 22 6 32l-60-4z" fill={b.shade} opacity="0.5" />
        <g fill={b.dot}>
          <circle cx="212" cy="334" r="5" />
          <circle cx="226" cy="356" r="5" />
          <circle cx="300" cy="334" r="5" />
          <circle cx="286" cy="356" r="5" />
        </g>
        <rect x="240" y="328" width="32" height="32" rx="10" fill={b.shade} />
      </g>
    )
  }
  return null
}

/** Glasses on the side-on walking beagle (`WalkingHound`), whose eye is at (172, 42). */
export function GlassesSide({ glasses }: { glasses: GlassesItem | null }) {
  if (glasses === 'reading') {
    const g = WARDROBE_COLORS.reading
    return (
      <g data-testid="glasses-reading" stroke={g.frame} strokeWidth={2.6} strokeLinecap="round" fill="none">
        <circle cx="174" cy="43" r="8.5" fill={g.glass} fillOpacity={0.25} />
        <path d="M165.5 42l-9-4M182.5 43l4 1" />
      </g>
    )
  }
  if (glasses === 'shades') {
    const g = WARDROBE_COLORS.shades
    return (
      <g data-testid="glasses-shades">
        <path d="M163 35h22c0 9-4 15-11 15s-11-6-11-15z" fill={g.lens} stroke={g.frame} strokeWidth={2} strokeLinejoin="round" />
        <path d="M168 38h5l-6 6z" fill={g.shine} opacity={0.4} />
        <path d="M163 36l-9-2" stroke={g.frame} strokeWidth={3} strokeLinecap="round" />
      </g>
    )
  }
  return null
}

/**
 * The reader's outfits on the side-on walking beagle. The pyjamas are drawn by
 * `WalkingHound` itself (they cover his legs too). The jumper replaces the body
 * and the bow tie sits at his neck, so they come in two layers.
 */
export function OutfitSideBody({ outfit }: { outfit: LookOutfit | null }) {
  const clip = useId()
  if (outfit !== 'jumper') return null
  const j = WARDROBE_COLORS.jumper
  return (
    <g data-testid="outfit-jumper">
      <defs>
        <clipPath id={clip}>
          <ellipse cx="104" cy="82" rx="54" ry="27" />
        </clipPath>
      </defs>
      <ellipse cx="104" cy="82" rx="54" ry="27" fill={j.base} />
      <g clipPath={`url(#${clip})`} stroke={j.knit} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {[68, 84].map((y) => (
          <path key={y} d={`M50 ${y}l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6`} />
        ))}
        <path d="M50 102h110" stroke={j.cuff} strokeWidth="9" />
      </g>
      {/* A rolled collar round his neck. */}
      <path d="M134 60c10 10 22 12 32 4l3 10c-14 8-28 6-38-4z" fill={j.cuff} />
    </g>
  )
}

export function OutfitSideNeck({ outfit }: { outfit: LookOutfit | null }) {
  if (outfit !== 'bowtie') return null
  const b = WARDROBE_COLORS.bowtie
  return (
    <g data-testid="outfit-bowtie" transform="translate(160 72) rotate(-20)">
      <path d="M0 0l-11-7v14zM0 0l11-7v14z" fill={b.base} />
      <circle cx="-6" cy="0" r="1.4" fill={b.dot} />
      <circle cx="6" cy="0" r="1.4" fill={b.dot} />
      <rect x="-3.5" y="-3.5" width="7" height="7" rx="2" fill={b.shade} />
    </g>
  )
}

export type { Look }
