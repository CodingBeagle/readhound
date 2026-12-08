import { forwardRef } from 'react'

import type { Postcard } from '@/domain/postcards'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'

import { INK, PAPER, PAW_PATH, POSTMARK, SCRIPT_FONT, postcardMessage, postmarkDate } from './art'

const p = t.postcards

/** The pawprint stamp: perforated edges, the cover's colour, Zico's paw. */
export function PawStamp({ colour, className }: { colour: string; className?: string }) {
  const holes = []
  for (let x = 0; x <= 100; x += 10) holes.push(<circle key={`t${x}`} cx={x} cy="0" r="3.4" />, <circle key={`b${x}`} cx={x} cy="120" r="3.4" />)
  for (let y = 10; y < 120; y += 10) holes.push(<circle key={`l${y}`} cx="0" cy={y} r="3.4" />, <circle key={`r${y}`} cx="100" cy={y} r="3.4" />)
  return (
    <svg viewBox="0 0 100 120" className={className} role="img" data-postcard-stamp aria-label={p.stampLabel} xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="120" fill="#ffffff" />
      <rect x="9" y="9" width="82" height="102" fill={colour} />
      <rect x="9" y="9" width="82" height="102" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" />
      <path d={PAW_PATH} transform="translate(50 56) scale(0.95)" fill="#ffffff" fillOpacity="0.92" />
      <text x="50" y="101" textAnchor="middle" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="11" fill="#ffffff" letterSpacing="1">
        1 WOOF
      </text>
      <g fill={PAPER}>{holes}</g>
    </svg>
  )
}

/**
 * The message side: Zico's handwritten note on the left; the pawprint stamp,
 * the postmark with the finish date and the address on the right. Sizes use
 * container units, so the card looks the same at any width.
 */
export const PostcardBack = forwardRef<HTMLDivElement, { card: Postcard; stampColour: string; className?: string }>(function PostcardBack(
  { card, stampColour, className },
  ref,
) {
  const { line, fact } = postcardMessage(card)
  return (
    <div
      ref={ref}
      role="group"
      aria-label={p.backLabel}
      className={cn('@container relative aspect-[3/2] overflow-hidden', className)}
      style={{ background: PAPER, color: INK, fontFamily: SCRIPT_FONT }}
      data-testid="postcard-back"
    >
      <div className="absolute inset-y-[7%] left-[6%] flex w-[52%] flex-col gap-[1.6cqw] text-[4.5cqw] leading-[1.12]">
        <p className="font-bold">{p.dear}</p>
        <p>{line}</p>
        <p>{fact}</p>
        <p className="mt-auto">{p.wish}</p>
        <p className="flex items-center gap-[1.5cqw] font-bold">
          {p.signOff} {t.mascot}
          <svg viewBox="-30 -30 60 64" className="size-[5cqw]" aria-hidden>
            <path d={PAW_PATH} fill={INK} />
          </svg>
        </p>
      </div>
      <div className="absolute inset-y-[8%] left-[61%] w-px" style={{ background: INK, opacity: 0.25 }} />
      <PawStamp colour={stampColour} className="absolute top-[6%] right-[5%] w-[16cqw] rotate-3 shadow-sm" />
      <svg viewBox="0 0 140 100" className="absolute top-[8%] left-[63%] w-[23cqw]" aria-hidden data-postcard-postmark style={{ color: POSTMARK }}>
        <g fill="none" stroke="currentColor" strokeOpacity="0.75">
          <circle cx="50" cy="50" r="42" strokeWidth="3" />
          <circle cx="50" cy="50" r="33" strokeWidth="1.5" />
          {[38, 50, 62].map((y) => (
            <path key={y} d={`M92 ${y} q8 -6 16 0 t16 0 t16 0`} strokeWidth="3" />
          ))}
        </g>
        <text x="50" y="40" textAnchor="middle" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="7.5" fill="currentColor" fillOpacity="0.8" letterSpacing="0.4">
          {p.postmarkCity}
        </text>
        <text x="50" y="60" textAnchor="middle" fontFamily="system-ui, sans-serif" fontWeight="700" fontSize="9.5" fill="currentColor" fillOpacity="0.85" data-testid="postmark-date">
          {postmarkDate(card.finishedOn)}
        </text>
      </svg>
      <div className="absolute right-[6%] bottom-[12%] left-[65%] flex flex-col gap-[2.6cqw] text-[3.6cqw] leading-none">
        {p.to.map((lineText) => (
          <p key={lineText} className="border-b pb-[0.8cqw]" style={{ borderColor: `${INK}55` }}>
            {lineText}
          </p>
        ))}
      </div>
    </div>
  )
})
