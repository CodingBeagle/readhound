import { Mail } from 'lucide-react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { isNewPostcard, postcardPlace } from '@/domain/postcards'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'

import { PostcardThumb } from './PostcardThumb'
import { useOpenedPostcards, usePostcards } from './usePostcards'

const h = t.postcards.home

/** Home: "You've got mail" while the newest postcard from a recent finish is unopened. */
export function PostcardMailCard({ className }: { className?: string }) {
  const cards = usePostcards()
  const opened = useOpenedPostcards()
  const { clock } = useServices()
  const today = todayOf(clock)
  const card = cards && opened ? cards.find((c) => isNewPostcard(c, opened, today)) : undefined
  if (!card) return null
  return (
    <Link
      to={`/postcards/${card.id}`}
      data-testid="postcard-mail"
      className={cn(
        'surface animate-rise group flex items-center gap-4 p-3 pr-4 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
    >
      <PostcardThumb card={card} className="w-28 shrink-0 -rotate-3 transition-transform group-hover:rotate-0 motion-reduce:transition-none" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          <Mail aria-hidden className="size-3.5 text-primary" />
          {h.kicker}
        </p>
        <p className="title text-lg leading-tight font-bold">{h.title(postcardPlace(card.title))}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{h.body}</p>
        <p className="mt-1.5 text-sm font-semibold text-primary">{h.action} →</p>
      </div>
    </Link>
  )
}
