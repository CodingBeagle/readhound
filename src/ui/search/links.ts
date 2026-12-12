import type { SourceRef } from '@/sources/types'

/** Where "find this book" links go: the add box at the top of Library. */
export const findBookLink = (text: string) => `/library?find=${encodeURIComponent(text)}`

/** The edition picker for a search hit. Open Library is the default source, so its links stay short. */
export const workLink = (work: SourceRef) =>
  `/library/work/${encodeURIComponent(work.id)}${work.source === 'openlibrary' ? '' : `?source=${work.source}`}`

/** The source named in a work link (see `workLink`). */
export const workSource = (param: string | null): SourceRef['source'] => (param === 'googlebooks' ? 'googlebooks' : 'openlibrary')
