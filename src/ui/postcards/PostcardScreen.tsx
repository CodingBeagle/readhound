import { BookOpen, ChevronLeft, ChevronRight, RefreshCw, Share2 } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import type { Postcard } from '@/domain/postcards'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/ui/components/ui/button'
import { dayLabel } from '@/ui/format'
import { EmptyState } from '@/ui/layout/EmptyState'
import { shareOrDownload } from '@/ui/wrapped/shareImage'

import { PostcardBack } from './PostcardBack'
import { PostcardFront } from './PostcardFront'
import { renderPostcardImage } from './shareImage'
import { useMarkPostcardOpened, usePostcardPalette, usePostcards } from './usePostcards'

const p = t.postcards

/** One postcard, big: tap it (or Turn over) to read Zico's note on the back. */
export function PostcardScreen() {
  const { readId = '' } = useParams()
  const cards = usePostcards()
  const markOpened = useMarkPostcardOpened()
  const index = cards?.findIndex((c) => c.id === readId) ?? -1
  const card = index >= 0 ? cards![index] : undefined

  useEffect(() => {
    if (card) void markOpened(card.id)
  }, [card, markOpened])

  if (!cards) return null
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-2">
        <Link to="/postcards">
          <ChevronLeft />
          {p.back}
        </Link>
      </Button>
      {card ? (
        // Keyed by card, so the next card arrives fresh and front side up.
        <PostcardView key={card.id} card={card} newer={cards[index - 1]} older={cards[index + 1]} />
      ) : (
        <EmptyState>{p.notFound}</EmptyState>
      )}
    </>
  )
}

function PostcardView({ card, newer, older }: { card: Postcard; newer?: Postcard; older?: Postcard }) {
  const palette = usePostcardPalette(card)
  const reduce = useReducedMotion()
  const [flipped, setFlipped] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const front = useRef<SVGSVGElement>(null)
  const back = useRef<HTMLDivElement>(null)

  async function share() {
    if (!front.current || !back.current) return
    setState('busy')
    try {
      const blob = await renderPostcardImage(card, palette, { front: front.current, back: back.current })
      await shareOrDownload(blob, `readhound-postcard-${card.finishedOn}.png`)
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="title text-2xl">{card.title}</h1>
      <p className="mb-5 text-sm text-muted-foreground">
        {card.authors.join(', ')}
        {card.authors.length > 0 && ' · '}
        {p.finishedOn(dayLabel(card.finishedOn))}
      </p>
      {/* The postcard drops in like it came through the letterbox. */}
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -60, rotate: -8 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, rotate: -1 }}
        transition={reduce ? { duration: 0.2 } : { type: 'spring', stiffness: 160, damping: 16 }}
        className="[perspective:1400px]"
      >
        {/* Tapping the card turns it over too; the Turn over button below is the keyboard way. */}
        <div
          onClick={() => setFlipped((f) => !f)}
          className="relative aspect-[3/2] w-full cursor-pointer"
          data-testid="postcard"
          data-side={flipped ? 'back' : 'front'}
        >
          <div
            className={cn(
              'relative size-full transition-transform duration-700 [transform-style:preserve-3d] motion-reduce:transition-none',
              flipped && '[transform:rotateY(180deg)]',
            )}
          >
            <div className="absolute inset-0 rounded-lg bg-white p-[3%] shadow-xl [backface-visibility:hidden]" aria-hidden={flipped}>
              <PostcardFront ref={front} title={card.title} scene={card.scene} palette={palette} seed={card.seed} className="block size-full rounded-[4px]" />
            </div>
            <div className="absolute inset-0 overflow-hidden rounded-lg shadow-xl [backface-visibility:hidden] [transform:rotateY(180deg)]" aria-hidden={!flipped}>
              <PostcardBack ref={back} card={card} stampColour={palette.stamp} className="size-full text-left" />
            </div>
          </div>
        </div>
      </motion.div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={() => setFlipped((f) => !f)} aria-pressed={flipped}>
          <RefreshCw />
          {p.turnOver}
        </Button>
        <Button variant="outline" onClick={() => void share()} disabled={state === 'busy'}>
          <Share2 />
          {state === 'busy' ? p.sharing : p.share}
        </Button>
        <Button asChild variant="ghost">
          <Link to={`/book/${card.entryId}`}>
            <BookOpen />
            {p.openBook}
          </Link>
        </Button>
      </div>
      <p className="mt-2 min-h-5 text-sm text-destructive" aria-live="polite">
        {state === 'failed' ? p.shareFailed : ''}
      </p>
      <nav className="mt-4 flex justify-between gap-2" aria-label={p.album}>
        {newer ? (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/postcards/${newer.id}`}>
              <ChevronLeft />
              {p.newer}
            </Link>
          </Button>
        ) : (
          <span />
        )}
        {older && (
          <Button asChild variant="ghost" size="sm">
            <Link to={`/postcards/${older.id}`}>
              {p.older}
              <ChevronRight />
            </Link>
          </Button>
        )}
      </nav>
    </div>
  )
}
