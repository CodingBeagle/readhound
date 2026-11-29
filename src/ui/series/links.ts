import type { SeriesMemberView } from '@/domain/series'
import { findBookLink } from '@/ui/search/links'

/** Where to look for a book of the series that isn't in the library: its catalog page, or a search. */
export function findLink(member: SeriesMemberView): string {
  if (member.member.olWorkId) return `/library/work/${member.member.olWorkId}`
  return findBookLink([member.title, member.member.authorName].filter(Boolean).join(' '))
}
