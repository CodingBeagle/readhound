/** Shared measures, colours and words of a postcard, for the artwork and the share image. */
import { postcardPlace, type Postcard, type PostcardFact } from '@/domain/postcards'
import { t } from '@/i18n'
import { dayLabel, formatNumber } from '@/ui/format'

const p = t.postcards

export const FRONT_W = 600
export const FRONT_H = 400
export const TITLE_FONT = '"Fraunces Variable", Georgia, "Times New Roman", serif'
export const SCRIPT_FONT = '"Caveat Variable", "Segoe Print", cursive'
export const TITLE_INK = '#fff8e7'
export const PAPER = '#fbf6ea'
export const INK = '#2d2a4a'
export const POSTMARK = '#5a5f8a'

/** How the place name sits on the front: cut short when very long, smaller as it grows. */
export function frontTitle(title: string): { text: string; size: number } {
  let text = postcardPlace(title)
  if (text.length > 34) text = `${text.slice(0, 32).trimEnd()}…`
  const size = Math.round(Math.max(24, Math.min(60, 540 / (text.length * 0.56))))
  return { text, size }
}

function factText(fact: PostcardFact): string {
  switch (fact.kind) {
    case 'quotes':
      return p.facts.quotes(fact.count)
    case 'reread':
      return p.facts.reread(fact.times)
    case 'rating':
      return p.facts.rating(formatNumber(fact.rating, 1))
    case 'pagesDays':
      return p.facts.pagesDays(formatNumber(fact.pages), fact.days)
    case 'days':
      return p.facts.days(fact.days)
    case 'pages':
      return p.facts.pages(formatNumber(fact.pages))
    case 'plain':
      return p.facts.plain
  }
}

/** Zico's words on the back: his line about the book's world, then one fact about the read. */
export function postcardMessage(card: Pick<Postcard, 'title' | 'scene' | 'line' | 'fact'>): { line: string; fact: string } {
  const lines = p.lines[card.scene]
  return { line: lines[card.line % lines.length]!(postcardPlace(card.title)), fact: factText(card.fact) }
}

/** The postmark's date, "8 DEC 2026". */
export function postmarkDate(date: string): string {
  return dayLabel(date).toUpperCase()
}

/** A pawprint, centred on 0,0, about 60 units wide. */
export const PAW_PATH =
  'M0 4 C-14 4 -22 18 -18 26 C-14 34 -4 30 0 30 C4 30 14 34 18 26 C22 18 14 4 0 4z M-21 -4 a7 9 -20 1 0 0.1 0z M-8 -16 a7 9 0 1 0 0.1 0z M8 -16 a7 9 0 1 0 0.1 0z M21 -4 a7 9 20 1 0 0.1 0z'

