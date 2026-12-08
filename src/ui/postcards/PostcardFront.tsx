import { forwardRef, useId, type ReactNode } from 'react'

import { seededRandom, type PostcardPalette, type PostcardScene } from '@/domain/postcards'
import { t } from '@/i18n'

import { FRONT_H, FRONT_W, SCRIPT_FONT, TITLE_FONT, TITLE_INK, frontTitle } from './art'

type Rand = () => number

/** A soft ridge of hills across the card, closed to the bottom edge. */
function ridge(rand: Rand, base: number, amp: number, bumps: number): string {
  const step = FRONT_W / bumps
  let d = `M0 ${FRONT_H} L0 ${base}`
  for (let i = 0; i < bumps; i++) {
    const x1 = i * step + step / 2
    const y1 = base - amp * (0.4 + rand() * 0.8)
    const x2 = (i + 1) * step
    const y2 = base - amp * rand() * 0.3
    d += ` Q${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }
  return `${d} L${FRONT_W} ${FRONT_H} Z`
}

function Stars({ rand, count, colour = '#ffffff' }: { rand: Rand; count: number; colour?: string }) {
  return (
    <g fill={colour}>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={(rand() * FRONT_W).toFixed(1)} cy={(rand() * 230).toFixed(1)} r={(0.6 + rand() * 1.6).toFixed(2)} opacity={(0.45 + rand() * 0.55).toFixed(2)} />
      ))}
    </g>
  )
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff" opacity="0.9">
      <ellipse cx="0" cy="0" rx="34" ry="13" />
      <ellipse cx="-14" cy="-8" rx="16" ry="12" />
      <ellipse cx="12" cy="-12" rx="19" ry="15" />
    </g>
  )
}

function Bird({ x, y, s = 1, colour }: { x: number; y: number; s?: number; colour: string }) {
  return <path d={`M${x - 9 * s} ${y - 3 * s} q${5 * s} ${-5 * s} ${9 * s} ${3 * s} q${4 * s} ${-8 * s} ${9 * s} ${-3 * s}`} fill="none" stroke={colour} strokeWidth={2.2 * s} strokeLinecap="round" />
}

function Windows({ rand, x, y, w, h, colour, chance = 0.55 }: { rand: Rand; x: number; y: number; w: number; h: number; colour: string; chance?: number }) {
  const cells: ReactNode[] = []
  for (let wy = y + 8; wy < y + h - 10; wy += 14) {
    for (let wx = x + 6; wx < x + w - 8; wx += 11) {
      if (rand() < chance) cells.push(<rect key={`${wx}-${wy}`} x={wx} y={wy} width="5" height="7" rx="1" fill={colour} />)
    }
  }
  return <>{cells}</>
}

function Castle({ rand, p }: { rand: Rand; p: PostcardPalette }) {
  const cx = 170 + rand() * 260
  const towers = [
    { x: cx - 92, w: 34, h: 120 },
    { x: cx - 20, w: 44, h: 170 + rand() * 30 },
    { x: cx + 62, w: 34, h: 110 + rand() * 30 },
  ]
  const ground = 300
  return (
    <g>
      <rect x={cx - 70} y={ground - 90} width="140" height="90" fill={p.near} />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={cx - 70 + i * 20} y={ground - 100} width="11" height="12" fill={p.near} />
      ))}
      {towers.map((tw, i) => (
        <g key={i}>
          <rect x={tw.x} y={ground - tw.h} width={tw.w} height={tw.h} fill={p.near} />
          <polygon points={`${tw.x - 6},${ground - tw.h} ${tw.x + tw.w / 2},${ground - tw.h - tw.w * 1.3} ${tw.x + tw.w + 6},${ground - tw.h}`} fill={p.detail} />
          <rect x={tw.x + tw.w / 2 - 3} y={ground - tw.h + 22} width="6" height="11" rx="3" fill={p.glow} />
        </g>
      ))}
      <path d={`M${towers[1]!.x + 22} ${ground - towers[1]!.h - 57} v-26 l22 7 l-22 7`} fill={p.glow} stroke={p.near} strokeWidth="2" />
      <path d={`M${cx - 16} ${ground} v-30 a16 16 0 0 1 32 0 v30z`} fill={p.glow} opacity="0.85" />
    </g>
  )
}

function Bat({ x, y, s, colour }: { x: number; y: number; s: number; colour: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 0 q-6 -9 -16 -6 q5 3 4 8 q4 -3 6 1 q2 -5 6 -3 q2 -4 6 3 q2 -4 6 -1 q-1 -5 4 -8 q-10 -3 -16 6z" fill={colour} />
}

function scene(name: PostcardScene, rand: Rand, p: PostcardPalette): ReactNode {
  switch (name) {
    case 'castle':
      return (
        <>
          <Stars rand={rand} count={45} />
          <circle cx={80 + rand() * 440} cy={70 + rand() * 30} r="30" fill={p.glow} opacity="0.95" />
          <path d={ridge(rand, 270, 60, 4)} fill={p.far} />
          <Castle rand={rand} p={p} />
          <path d={ridge(rand, 330, 30, 3)} fill={p.near} />
        </>
      )
    case 'space': {
      const px = 380 + rand() * 120
      const py = 130 + rand() * 40
      return (
        <>
          <Stars rand={rand} count={90} />
          <circle cx={px} cy={py} r="70" fill={p.far} />
          <circle cx={px - 22} cy={py - 20} r="14" fill="#ffffff" opacity="0.18" />
          <ellipse cx={px} cy={py} rx="118" ry="22" fill="none" stroke={p.detail} strokeWidth="9" opacity="0.9" transform={`rotate(-18 ${px} ${py})`} />
          <circle cx={90 + rand() * 120} cy={70 + rand() * 50} r="18" fill={p.glow} />
          <g transform={`translate(${150 + rand() * 80} ${230}) rotate(35)`}>
            <path d="M0 -38 q14 16 14 44 h-28 q0 -28 14 -44z" fill="#f4f1ea" />
            <circle cx="0" cy="-6" r="6" fill={p.detail} />
            <path d="M-14 0 l-10 16 h10z M14 0 l10 16 h-10z" fill={p.far} />
            <path d="M-8 8 q8 22 16 0z" fill={p.glow} />
          </g>
          <path d={`M0 ${FRONT_H} L0 330 Q300 270 600 330 L600 ${FRONT_H}Z`} fill={p.near} />
          {Array.from({ length: 4 }, (_, i) => (
            <ellipse key={i} cx={60 + i * 140 + rand() * 50} cy={350 + rand() * 25} rx={14 + rand() * 12} ry="5" fill="#000000" opacity="0.2" />
          ))}
        </>
      )
    }
    case 'haunted': {
      const mx = 380 + rand() * 140
      return (
        <>
          <Stars rand={rand} count={25} />
          <circle cx={mx} cy="95" r="52" fill={p.glow} />
          <circle cx={mx + 22} cy="78" r="9" fill="#000000" opacity="0.06" />
          {Array.from({ length: 3 }, (_, i) => (
            <Bat key={i} x={mx - 120 + rand() * 200} y={60 + rand() * 90} s={0.9 + rand() * 0.6} colour={p.near} />
          ))}
          <path d={ridge(rand, 280, 40, 3)} fill={p.far} />
          <g fill={p.near}>
            <polygon points="140,300 140,215 200,170 262,215 262,300" />
            <polygon points="198,180 205,140 218,140 220,196" />
          </g>
          <rect x="160" y="232" width="16" height="20" fill={p.glow} opacity="0.85" />
          <rect x="226" y="236" width="16" height="20" fill={p.glow} opacity="0.6" />
          <path d="M60 330 C70 260 66 210 52 170 M60 250 C40 230 30 220 18 214 M63 225 C80 205 92 200 108 196 M56 196 C48 180 44 172 30 166" stroke={p.near} strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d={ridge(rand, 325, 18, 3)} fill={p.near} />
          <ellipse cx={330 + rand() * 60} cy="338" rx="13" ry="10" fill={p.detail} />
          <ellipse cx={385 + rand() * 60} cy="342" rx="10" ry="8" fill={p.detail} />
        </>
      )
    }
    case 'city': {
      const back: ReactNode[] = []
      const front: ReactNode[] = []
      for (let x = -10; x < FRONT_W; ) {
        const w = 34 + rand() * 40
        const h = 110 + rand() * 120
        back.push(<rect key={x} x={x} y={300 - h} width={w + 1} height={h + 100} fill={p.far} />)
        x += w
      }
      for (let x = -20; x < FRONT_W; ) {
        const w = 44 + rand() * 50
        const h = 60 + rand() * 110
        front.push(
          <g key={x}>
            <rect x={x} y={330 - h} width={w + 1} height={h + 80} fill={p.near} />
            <Windows rand={rand} x={x} y={330 - h} w={w} h={h} colour={p.glow} />
          </g>,
        )
        x += w + 4
      }
      return (
        <>
          <Stars rand={rand} count={30} />
          <circle cx={60 + rand() * 480} cy="70" r="24" fill={p.glow} opacity="0.9" />
          {back}
          {front}
          <rect x="0" y="340" width={FRONT_W} height="60" fill={p.near} />
          <rect x="0" y="352" width={FRONT_W} height="4" fill={p.detail} opacity="0.5" />
        </>
      )
    }
    case 'sunset':
      return (
        <>
          <circle cx={200 + rand() * 200} cy="250" r="80" fill={p.glow} opacity="0.9" />
          <Cloud x={90 + rand() * 80} y={90} s={0.9} />
          <Bird x={380 + rand() * 60} y={100} colour={p.near} />
          <Bird x={420 + rand() * 60} y={124} s={0.8} colour={p.near} />
          <path d={ridge(rand, 270, 40, 3)} fill={p.far} />
          <path d={ridge(rand, 320, 40, 2)} fill={p.near} />
          <path transform={`translate(${470 + rand() * 50} ${180}) scale(1.2)`} d="M0 6 C-12 -4 -6 -14 0 -7 C6 -14 12 -4 0 6z" fill={p.detail} />
          <path transform={`translate(${110 + rand() * 40} ${200}) scale(0.8)`} d="M0 6 C-12 -4 -6 -14 0 -7 C6 -14 12 -4 0 6z" fill={p.detail} opacity="0.8" />
        </>
      )
    case 'ruins': {
      const x0 = 150 + rand() * 120
      return (
        <>
          <circle cx={460 + rand() * 80} cy="90" r="38" fill={p.glow} opacity="0.85" />
          <Bird x={120 + rand() * 80} y={90} colour={p.near} s={0.8} />
          <path d={ridge(rand, 280, 30, 3)} fill={p.far} />
          <rect x={x0 - 14} y="140" width="250" height="20" fill={p.detail} />
          <polygon points={`${x0 - 14},140 ${x0 + 111},96 ${x0 + 236},140`} fill={p.detail} />
          {Array.from({ length: 5 }, (_, i) => {
            const h = i === 3 ? 60 + rand() * 40 : 150
            return (
              <g key={i}>
                <rect x={x0 + i * 50} y={310 - h} width="22" height={h} fill={p.detail} />
                <rect x={x0 + i * 50 - 4} y={310 - h} width="30" height="8" fill={p.detail} />
                <line x1={x0 + i * 50 + 7} y1={318 - h} x2={x0 + i * 50 + 7} y2="310" stroke="#000000" strokeOpacity="0.08" strokeWidth="3" />
              </g>
            )
          })}
          <rect x={x0 + 150} y="296" width="40" height="14" rx="4" fill={p.detail} transform={`rotate(12 ${x0 + 170} 303)`} />
          <path d={ridge(rand, 330, 18, 2)} fill={p.near} />
        </>
      )
    }
    case 'seaside': {
      const bx = 360 + rand() * 140
      return (
        <>
          <circle cx={80 + rand() * 120} cy="80" r="34" fill={p.glow} />
          <Cloud x={340 + rand() * 120} y={70} s={1} />
          <Bird x={260 + rand() * 60} y={120} colour="#3b4a5a" />
          <rect x="0" y="230" width={FRONT_W} height="120" fill={p.far} />
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d={`M${rand() * 560} ${250 + i * 14} q10 -6 20 0 t20 0`} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2.5" fill="none" />
          ))}
          <g transform={`translate(${bx} 236)`}>
            <path d="M-26 0 h52 l-8 12 h-36z" fill={p.detail} />
            <path d="M0 -2 v-50 l28 46z" fill="#ffffff" />
            <path d="M-3 -6 v-38 l-18 38z" fill="#fff4dc" />
          </g>
          <path d={`M0 ${FRONT_H} L0 315 Q150 290 300 318 T600 300 L600 ${FRONT_H}Z`} fill={p.near} />
          <g transform={`translate(${40 + rand() * 60} 336)`}>
            <circle r="9" fill="#e86f5a" />
            <circle cx="20" cy="6" r="6" fill="#f6c15a" />
          </g>
        </>
      )
    }
    case 'meadow': {
      const bx = 380 + rand() * 120
      return (
        <>
          <circle cx={70 + rand() * 80} cy="76" r="32" fill={p.glow} />
          <Cloud x={220 + rand() * 80} y={80} s={1.1} />
          <Cloud x={520} y={150} s={0.7} />
          <path d={ridge(rand, 270, 50, 3)} fill={p.far} />
          <path d={ridge(rand, 320, 40, 2)} fill={p.near} />
          <g transform={`translate(${bx} ${120 + rand() * 40})`}>
            <path d="M0 -42 C26 -42 34 -16 22 6 L8 22 H-8 L-22 6 C-34 -16 -26 -42 0 -42z" fill={p.detail} />
            <path d="M0 -42 C10 -42 12 -14 8 22 H-8 C-12 -14 -10 -42 0 -42z" fill="#ffffff" opacity="0.35" />
            <path d="M-7 22 l2 12 M7 22 l-2 12" stroke="#5a4636" strokeWidth="1.5" />
            <rect x="-7" y="33" width="14" height="10" rx="2" fill="#8a5a3a" />
          </g>
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={(rand() * FRONT_W).toFixed(1)} cy={(330 + rand() * 60).toFixed(1)} r={(2 + rand() * 2.5).toFixed(1)} fill={i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? p.glow : p.detail} />
          ))}
        </>
      )
    }
    case 'mountains': {
      const peaks = Array.from({ length: 4 }, (_, i) => ({ x: 40 + i * 160 + rand() * 60, h: 140 + rand() * 90 }))
      return (
        <>
          <circle cx={300 + rand() * 120} cy="96" r="40" fill={p.glow} />
          <Cloud x={120 + rand() * 60} y={90} s={0.9} />
          <Bird x={480} y={80} colour="#5a4a5a" s={0.8} />
          {peaks.map((pk, i) => (
            <g key={i}>
              <polygon points={`${pk.x - 150},300 ${pk.x},${300 - pk.h} ${pk.x + 150},300`} fill={p.far} />
              <polygon points={`${pk.x - 36},${300 - pk.h + 36 * (pk.h / 150)} ${pk.x},${300 - pk.h} ${pk.x + 36},${300 - pk.h + 36 * (pk.h / 150)} ${pk.x + 14},${300 - pk.h + 28 * (pk.h / 150)} ${pk.x},${300 - pk.h + 42 * (pk.h / 150)} ${pk.x - 14},${300 - pk.h + 28 * (pk.h / 150)}`} fill={p.detail} />
            </g>
          ))}
          <path d={ridge(rand, 320, 24, 3)} fill={p.near} opacity="0.85" />
          {Array.from({ length: 9 }, (_, i) => {
            const x = i * 70 + rand() * 40
            const h = 40 + rand() * 30
            return <polygon key={i} points={`${x - 13},${350} ${x},${350 - h} ${x + 13},${350}`} fill={p.near} />
          })}
          <rect x="0" y="348" width={FRONT_W} height="52" fill={p.near} />
        </>
      )
    }
  }
}

export interface PostcardFrontProps {
  title: string
  scene: PostcardScene
  palette: PostcardPalette
  seed: number
  className?: string
  /** Leaves the words off (thumbnails keep them; the share image draws its own). */
  bare?: boolean
}

/**
 * The picture side of a postcard: an original scene for the book's world
 * (design doc, Pawprint postcards), drawn from the card's seed so every book
 * gets its own place, with "Greetings from" and the book's title.
 */
export const PostcardFront = forwardRef<SVGSVGElement, PostcardFrontProps>(function PostcardFront({ title, scene: name, palette, seed, className, bare }, ref) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const rand = seededRandom(seed)
  const { text, size } = frontTitle(title)
  return (
    <svg ref={ref} viewBox={`0 0 ${FRONT_W} ${FRONT_H}`} className={className} role="img" aria-label={t.postcards.frontLabel(text)} data-scene={name}>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.skyTop} />
          <stop offset="1" stopColor={palette.skyBottom} />
        </linearGradient>
        <linearGradient id={`shade${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      <rect width={FRONT_W} height={FRONT_H} fill={`url(#sky${id})`} />
      {scene(name, rand, palette)}
      <rect y="270" width={FRONT_W} height="130" fill={`url(#shade${id})`} />
      {!bare && (
        <g data-postcard-text>
          <text x="30" y="52" fontFamily={SCRIPT_FONT} fontSize="34" fontWeight="700" fill={TITLE_INK} stroke="#000000" strokeOpacity="0.35" strokeWidth="3" paintOrder="stroke">
            {t.postcards.greetings}
          </text>
          <text x="30" y="372" fontFamily={TITLE_FONT} fontSize={size} fontWeight="900" fill={TITLE_INK} stroke={palette.near} strokeWidth={size / 9} strokeLinejoin="round" paintOrder="stroke">
            {text}
          </text>
        </g>
      )}
    </svg>
  )
})
