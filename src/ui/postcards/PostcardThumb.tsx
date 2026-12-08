import type { Postcard } from '@/domain/postcards'
import { cn } from '@/lib/utils'

import { PostcardFront } from './PostcardFront'
import { usePostcardPalette } from './usePostcards'

/** A postcard's front with its white rim, as it lies in the album or on Home. */
export function PostcardThumb({ card, className }: { card: Postcard; className?: string }) {
  const palette = usePostcardPalette(card)
  return (
    <div className={cn('rounded-md bg-white p-[3.5%] shadow-md ring-1 ring-black/5', className)}>
      <PostcardFront title={card.title} scene={card.scene} palette={palette} seed={card.seed} className="block h-auto w-full rounded-[3px]" />
    </div>
  )
}
