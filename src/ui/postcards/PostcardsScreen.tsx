import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { isNewPostcard, type Postcard } from '@/domain/postcards'
import { t } from '@/i18n'
import { BackLink } from '@/ui/books/BackLink'
import { Button } from '@/ui/components/ui/button'
import { dayLabel } from '@/ui/format'
import { EmptyState } from '@/ui/layout/EmptyState'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'

import { PostcardThumb } from './PostcardThumb'
import { useOpenedPostcards, usePostcards } from './usePostcards'

const p = t.postcards

/** Zico's postcard album (design doc, Pawprint postcards): one card per finished read, by year, newest first. */
export function PostcardsScreen() {
  const cards = usePostcards()
  const opened = useOpenedPostcards()
  const { clock } = useServices()
  const today = todayOf(clock)
  if (!cards || !opened) return null

  const years = new Map<string, Postcard[]>()
  for (const card of cards) {
    const year = card.finishedOn.slice(0, 4)
    years.set(year, [...(years.get(year) ?? []), card])
  }

  return (
    <>
      <BackLink />
      <ScreenHeader title={p.title} />
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">
        {p.hint} {cards.length > 0 && <span className="font-medium text-foreground">{p.count(cards.length)}</span>}
      </p>
      {cards.length === 0 && (
        <EmptyState>
          <p className="mb-3">{p.empty}</p>
          <Button asChild variant="outline">
            <Link to="/library">{p.emptyAction}</Link>
          </Button>
        </EmptyState>
      )}
      {[...years].map(([year, list]) => (
        <section key={year} aria-labelledby={`postcards-${year}`} className="mb-6">
          <h2 id={`postcards-${year}`} className="title mb-3 text-xl">
            {year}
          </h2>
          <ul className="stagger grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            {list.map((card, i) => (
              <li key={card.id}>
                <Link
                  to={`/postcards/${card.id}`}
                  className="group block rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  data-testid="postcard-link"
                >
                  <div className="relative">
                    <PostcardThumb
                      card={card}
                      className={i % 2 ? 'rotate-1 transition-transform group-hover:rotate-0 motion-reduce:transition-none' : '-rotate-1 transition-transform group-hover:rotate-0 motion-reduce:transition-none'}
                    />
                    {isNewPostcard(card, opened, today) && (
                      <span className="absolute -top-2 -right-1 rounded-full bg-primary px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-primary-foreground uppercase shadow">
                        {p.new}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-sm font-medium">{card.title}</p>
                  <p className="text-xs text-muted-foreground">{dayLabel(card.finishedOn)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
